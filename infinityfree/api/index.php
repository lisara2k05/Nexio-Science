<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$configPath = dirname(__DIR__) . '/private/config.php';
$config = is_file($configPath) ? require $configPath : [];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigin = $config['allowed_origin'] ?? '';

if ($origin !== '') {
    if (!is_string($allowedOrigin) || $allowedOrigin === '' || !hash_equals($allowedOrigin, $origin)) {
        respond(403, ['message' => 'This website is not allowed to use the API.']);
    }
    header('Access-Control-Allow-Origin: ' . $allowedOrigin);
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    header('Vary: Origin');
}

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function sheets_request(string $action, string $sheet, array $values = []): mixed
{
    global $config;
    if (empty($config['sheets_api_url']) || empty($config['sheets_api_secret'])) {
        respond(503, ['message' => 'Google Sheets is not configured. Set it in the private PHP config file.']);
    }
    if (!function_exists('curl_init')) {
        respond(503, ['message' => 'The hosting account needs the PHP cURL extension enabled.']);
    }

    $payload = array_merge([
        'action' => $action,
        'sheet' => $sheet,
        'secret' => $config['sheets_api_secret'],
    ], $values);
    $curl = curl_init($config['sheets_api_url']);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 4,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 20,
    ]);
    $raw = curl_exec($curl);
    $curlError = curl_error($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    if ($raw === false) {
        error_log('Google Sheets request failed: ' . $curlError);
        respond(502, ['message' => 'Could not reach Google Sheets. Check the Apps Script deployment and try again.']);
    }

    $result = json_decode($raw, true);
    if (!is_array($result) || !($result['ok'] ?? false)) {
        error_log('Google Sheets returned an unsuccessful response.');
        respond(502, ['message' => 'Google Sheets rejected the request. Check the Apps Script deployment and configuration.']);
    }
    if ($status >= 400) {
        respond(502, ['message' => 'Google Sheets returned an error. Check the Apps Script deployment.']);
    }
    return $result['data'] ?? null;
}

function read_sheet(string $sheet): array
{
    $rows = sheets_request('read', $sheet);
    return is_array($rows) ? $rows : [];
}

function append_unique(string $sheet, array $record, array $uniqueBy, string $uniqueMode = 'all'): array
{
    $result = sheets_request('appendUnique', $sheet, [
        'record' => $record,
        'uniqueBy' => $uniqueBy,
        'uniqueMode' => $uniqueMode,
    ]);
    return is_array($result) ? $result : [];
}

function normalized(mixed $value): string
{
    return strtolower(trim((string) ($value ?? '')));
}

function make_id(): string
{
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    $hex = bin2hex($bytes);
    return sprintf('%s-%s-%s-%s-%s', substr($hex, 0, 8), substr($hex, 8, 4), substr($hex, 12, 4), substr($hex, 16, 4), substr($hex, 20));
}

function public_user(array $user): array
{
    return [
        'id' => (string) ($user['id'] ?? ''),
        '_id' => (string) ($user['id'] ?? ''),
        'name' => (string) ($user['name'] ?? ''),
        'email' => (string) ($user['email'] ?? ''),
        'username' => (string) ($user['username'] ?? ''),
        'role' => (string) ($user['role'] ?? 'student'),
        'createdAt' => $user['createdAt'] ?? null,
    ];
}

function public_course(array $course): array
{
    $course['id'] = (string) ($course['id'] ?? '');
    $course['_id'] = $course['id'];
    $course['published'] = normalized($course['published'] ?? 'true') !== 'false';
    $course['nextClass'] = $course['nextClass'] ?: null;
    return $course;
}

function find_user(string $userId): ?array
{
    foreach (read_sheet('Users') as $user) {
        if ((string) ($user['id'] ?? '') === $userId) return $user;
    }
    return null;
}

function find_course(string $courseId): ?array
{
    foreach (read_sheet('Classes') as $course) {
        if ((string) ($course['id'] ?? '') === $courseId) return $course;
    }
    return null;
}

function base64url_encode(string $value): string
{
    return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
}

function create_token(array $user): string
{
    global $config;
    $header = base64url_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload = base64url_encode(json_encode([
        'sub' => (string) $user['id'],
        'iat' => time(),
        'exp' => time() + (7 * 24 * 60 * 60),
    ]));
    $signature = base64url_encode(hash_hmac('sha256', $header . '.' . $payload, $config['jwt_secret'], true));
    return $header . '.' . $payload . '.' . $signature;
}

function authenticate(): array
{
    global $config;
    $authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/^Bearer\s+(\S+)$/i', $authorization, $matches)) {
        respond(401, ['message' => 'Please log in to continue.']);
    }
    $parts = explode('.', $matches[1]);
    if (count($parts) !== 3) respond(401, ['message' => 'Your session has expired. Please log in again.']);
    [$encodedHeader, $encodedPayload, $signature] = $parts;
    $expected = base64url_encode(hash_hmac('sha256', $encodedHeader . '.' . $encodedPayload, $config['jwt_secret'], true));
    $header = json_decode((string) base64_decode(strtr($encodedHeader, '-_', '+/')), true);
    $payload = json_decode((string) base64_decode(strtr($encodedPayload, '-_', '+/')), true);
    if (!hash_equals($expected, $signature) || ($header['alg'] ?? '') !== 'HS256'
        || !is_array($payload) || (int) ($payload['exp'] ?? 0) < time()) {
        respond(401, ['message' => 'Your session has expired. Please log in again.']);
    }
    $user = find_user((string) ($payload['sub'] ?? ''));
    if (!$user) respond(401, ['message' => 'Your session is no longer valid. Please log in again.']);
    return $user;
}

function require_role(array $user, string $role): void
{
    if (($user['role'] ?? '') !== $role) {
        respond(403, ['message' => $role === 'admin'
            ? 'This action is only available to the teacher.'
            : 'This portal is only available to students.']);
    }
}

function public_result(array $result, ?array $course): array
{
    $result['id'] = (string) ($result['id'] ?? '');
    $result['_id'] = $result['id'];
    $result['score'] = (float) ($result['score'] ?? 0);
    $result['maxScore'] = (float) ($result['maxScore'] ?? 0);
    $result['course'] = $course ? [
        'id' => (string) $course['id'],
        '_id' => (string) $course['id'],
        'title' => (string) ($course['title'] ?? ''),
        'grade' => (string) ($course['grade'] ?? ''),
    ] : null;
    return $result;
}

function request_body(): array
{
    $raw = file_get_contents('php://input');
    if (strlen($raw) > 20480) respond(413, ['message' => 'The request is too large.']);
    try {
        $body = json_decode($raw ?: '{}', true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        respond(400, ['message' => 'The request body must be valid JSON.']);
    }
    if (!is_array($body)) respond(400, ['message' => 'The request body must be a JSON object.']);
    return $body;
}

function rate_limit_login(): void
{
    session_name('science_login_limit');
    session_start();
    $now = time();
    $attempts = $_SESSION['attempts'] ?? ['started' => $now, 'count' => 0];
    if ($now - (int) $attempts['started'] >= 900) $attempts = ['started' => $now, 'count' => 0];
    if ((int) $attempts['count'] >= 30) {
        session_write_close();
        respond(429, ['message' => 'Too many login attempts. Please wait a few minutes and try again.']);
    }
    $attempts['count'] = (int) $attempts['count'] + 1;
    $_SESSION['attempts'] = $attempts;
    session_write_close();
}

function route_request(): void
{
    global $config;
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $route = preg_replace('#^/api#', '', $requestPath);
    $route = rtrim($route, '/') ?: '/';

    if ($method === 'GET' && $route === '/health') {
        respond(200, ['status' => 'ok', 'storage' => 'google-sheets']);
    }

    if ($method === 'POST' && $route === '/auth/login') {
        rate_limit_login();
        $body = request_body();
        $identifier = normalized($body['identifier'] ?? $body['email'] ?? '');
        $password = is_string($body['password'] ?? null) ? $body['password'] : '';
        $user = null;
        foreach (read_sheet('Users') as $candidate) {
            if (normalized($candidate['email'] ?? '') === $identifier
                || normalized($candidate['username'] ?? '') === $identifier) {
                $user = $candidate;
                break;
            }
        }
        if (!$user || !password_verify($password, (string) ($user['passwordHash'] ?? ''))) {
            respond(401, ['message' => 'That username/email and password combination wasn’t recognized.']);
        }
        respond(200, [
            'token' => create_token($user),
            'user' => [
                'id' => (string) $user['id'],
                'name' => (string) $user['name'],
                'email' => (string) ($user['email'] ?? ''),
                'username' => (string) ($user['username'] ?? ''),
                'role' => (string) $user['role'],
            ],
        ]);
    }

    if ($method === 'GET' && $route === '/courses') {
        $courses = array_values(array_filter(read_sheet('Classes'), fn($course) => normalized($course['published'] ?? 'true') !== 'false'));
        respond(200, array_map('public_course', $courses));
    }

    if ($method === 'GET' && $route === '/enrollments/mine') {
        $user = authenticate();
        $coursesById = [];
        foreach (read_sheet('Classes') as $course) $coursesById[(string) $course['id']] = $course;
        $result = [];
        foreach (read_sheet('Enrollments') as $enrollment) {
            if ((string) ($enrollment['studentId'] ?? '') !== (string) $user['id']) continue;
            $course = $coursesById[(string) ($enrollment['courseId'] ?? '')] ?? null;
            if (!$course || normalized($course['published'] ?? 'true') === 'false') continue;
            $result[] = [
                'id' => (string) $enrollment['id'],
                '_id' => (string) $enrollment['id'],
                'student' => (string) $enrollment['studentId'],
                'course' => public_course($course),
                'createdAt' => $enrollment['createdAt'] ?? null,
            ];
        }
        respond(200, $result);
    }

    if ($method === 'GET' && $route === '/student/results') {
        $user = authenticate();
        require_role($user, 'student');
        $coursesById = [];
        foreach (read_sheet('Classes') as $course) $coursesById[(string) $course['id']] = $course;
        $results = [];
        foreach (read_sheet('Results') as $result) {
            if ((string) ($result['studentId'] ?? '') === (string) $user['id']) {
                $results[] = public_result($result, $coursesById[(string) ($result['courseId'] ?? '')] ?? null);
            }
        }
        usort($results, fn($a, $b) => strtotime((string) $a['testDate']) <=> strtotime((string) $b['testDate']));
        respond(200, $results);
    }

    if ($method === 'POST' && $route === '/enrollments') {
        $user = authenticate();
        require_role($user, 'student');
        $body = request_body();
        $course = find_course((string) ($body['courseId'] ?? ''));
        if (!$course || normalized($course['published'] ?? 'true') === 'false') {
            respond(404, ['message' => 'That class is no longer available.']);
        }
        $enrollment = [
            'id' => make_id(),
            'studentId' => (string) $user['id'],
            'courseId' => (string) $course['id'],
            'createdAt' => gmdate(DATE_ATOM),
        ];
        $created = append_unique('Enrollments', $enrollment, ['studentId', 'courseId']);
        if ($created['duplicate'] ?? false) respond(409, ['message' => 'You’re already enrolled in this class.']);
        respond(201, [
            'id' => $enrollment['id'],
            '_id' => $enrollment['id'],
            'student' => $enrollment['studentId'],
            'course' => public_course($course),
            'createdAt' => $enrollment['createdAt'],
        ]);
    }

    if ($route === '/admin/students' && $method === 'GET') {
        $user = authenticate();
        require_role($user, 'admin');
        $students = array_values(array_filter(read_sheet('Users'), fn($item) => ($item['role'] ?? '') === 'student'));
        usort($students, fn($a, $b) => strtotime((string) ($b['createdAt'] ?? '')) <=> strtotime((string) ($a['createdAt'] ?? '')));
        respond(200, array_map('public_user', $students));
    }

    if ($route === '/admin/students' && $method === 'POST') {
        $admin = authenticate();
        require_role($admin, 'admin');
        $body = request_body();
        $name = trim(is_string($body['name'] ?? null) ? $body['name'] : '');
        $username = trim(is_string($body['username'] ?? null) ? $body['username'] : '');
        $email = normalized($body['email'] ?? '');
        $password = is_string($body['password'] ?? null) ? $body['password'] : '';
        $courseId = is_string($body['courseId'] ?? null) ? $body['courseId'] : '';
        if ($name === '' || strlen($name) > 80 || !preg_match('/^[a-zA-Z0-9._-]{3,32}$/', $username)
            || ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL))
            || strlen($password) < 12 || strlen($password) > 72) {
            respond(400, ['message' => 'Enter a name, username (3–32 letters/numbers/._-), optional valid email, and a password between 12 and 72 characters.']);
        }
        $course = $courseId !== '' ? find_course($courseId) : null;
        if ($courseId !== '' && !$course) respond(404, ['message' => 'That class could not be found.']);
        $student = [
            'id' => make_id(),
            'name' => $name,
            'email' => $email,
            'username' => $username,
            'passwordHash' => password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]),
            'role' => 'student',
            'createdAt' => gmdate(DATE_ATOM),
        ];
        $created = append_unique('Users', $student, $email !== '' ? ['username', 'email'] : ['username'], 'any');
        if ($created['duplicate'] ?? false) respond(409, ['message' => 'That username or email is already in use.']);
        if ($course) {
            append_unique('Enrollments', [
                'id' => make_id(),
                'studentId' => $student['id'],
                'courseId' => (string) $course['id'],
                'createdAt' => gmdate(DATE_ATOM),
            ], ['studentId', 'courseId']);
        }
        respond(201, public_user($student));
    }

    if ($method === 'POST' && $route === '/admin/courses') {
        $user = authenticate();
        require_role($user, 'admin');
        $body = request_body();
        $title = trim(is_string($body['title'] ?? null) ? $body['title'] : '');
        $grade = trim(is_string($body['grade'] ?? null) ? $body['grade'] : '');
        $format = $body['format'] ?? '';
        $schedule = is_string($body['schedule'] ?? null) ? trim($body['schedule']) : '';
        $description = is_string($body['description'] ?? null) ? trim($body['description']) : '';
        $nextClass = is_string($body['nextClass'] ?? null) ? trim($body['nextClass']) : '';
        if ($title === '' || strlen($title) > 120 || $grade === '' || strlen($grade) > 40 || strlen($description) > 600) {
            respond(400, ['message' => 'A class name and grade or level are required.']);
        }
        if ($nextClass !== '' && strtotime($nextClass) === false) respond(400, ['message' => 'Enter a valid next class date.']);
        $course = [
            'id' => make_id(),
            'title' => $title,
            'grade' => $grade,
            'format' => in_array($format, ['In person', 'Online', 'Hybrid'], true) ? $format : 'In person',
            'schedule' => substr($schedule, 0, 120),
            'description' => $description,
            'nextClass' => $nextClass !== '' ? gmdate(DATE_ATOM, strtotime($nextClass)) : '',
            'published' => 'true',
            'createdAt' => gmdate(DATE_ATOM),
        ];
        append_unique('Classes', $course, ['id']);
        respond(201, public_course($course));
    }

    if ($method === 'POST' && $route === '/admin/test-results') {
        $admin = authenticate();
        require_role($admin, 'admin');
        $body = request_body();
        $studentId = is_string($body['studentId'] ?? null) ? $body['studentId'] : '';
        $courseId = is_string($body['courseId'] ?? null) ? $body['courseId'] : '';
        $title = trim(is_string($body['title'] ?? null) ? $body['title'] : '');
        $score = filter_var($body['score'] ?? null, FILTER_VALIDATE_FLOAT);
        $maxScore = filter_var($body['maxScore'] ?? null, FILTER_VALIDATE_FLOAT);
        $testDate = is_string($body['testDate'] ?? null) ? trim($body['testDate']) : '';
        $remarks = is_string($body['remarks'] ?? null) ? trim($body['remarks']) : '';
        $dateTimestamp = $testDate !== '' ? strtotime($testDate) : false;
        if ($studentId === '' || $courseId === '' || $title === '' || strlen($title) > 120
            || $score === false || $maxScore === false || $score < 0 || $maxScore <= 0 || $score > $maxScore
            || $dateTimestamp === false || strlen($remarks) > 500) {
            respond(400, ['message' => 'Enter a test title, an enrolled student, a class, a valid date, and a score within the maximum mark.']);
        }
        $student = find_user($studentId);
        $course = find_course($courseId);
        if (!$student || ($student['role'] ?? '') !== 'student' || !$course) {
            respond(404, ['message' => 'That student or class could not be found.']);
        }
        $enrolled = false;
        foreach (read_sheet('Enrollments') as $enrollment) {
            if ((string) ($enrollment['studentId'] ?? '') === $studentId
                && (string) ($enrollment['courseId'] ?? '') === $courseId) {
                $enrolled = true;
                break;
            }
        }
        if (!$enrolled) respond(400, ['message' => 'The student must be enrolled in the selected class before recording a result.']);
        $result = [
            'id' => make_id(),
            'studentId' => $studentId,
            'courseId' => $courseId,
            'title' => $title,
            'score' => (float) $score,
            'maxScore' => (float) $maxScore,
            'testDate' => gmdate(DATE_ATOM, $dateTimestamp),
            'remarks' => $remarks,
            'createdAt' => gmdate(DATE_ATOM),
        ];
        append_unique('Results', $result, ['id']);
        respond(201, public_result($result, $course));
    }

    respond(404, ['message' => 'The requested API route was not found.']);
}

if (empty($config['jwt_secret']) || strlen((string) $config['jwt_secret']) < 32) {
    respond(503, ['message' => 'The private PHP config is missing a valid JWT secret.']);
}

try {
    route_request();
} catch (Throwable $error) {
    error_log('API request failed: ' . $error->getMessage());
    respond(500, ['message' => 'The server couldn’t complete that request. Check the API configuration and try again.']);
}
