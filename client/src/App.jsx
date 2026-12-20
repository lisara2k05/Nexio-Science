import { useEffect, useMemo, useState } from "react";
import {
  Atom, BookMarked, BookOpen, CalendarDays, Check, ChevronDown, ChevronRight,
  CircleHelp, ClipboardCheck, FileText, FlaskConical, GraduationCap,
  LayoutDashboard, LogOut, MapPin, Menu, MessageCircle, Moon, NotebookPen,
  Plus, RefreshCw, Sparkles, Sun, TrendingUp, UserRound, Users, Wind, X,
} from "lucide-react";

const apiBaseUrl = import.meta.env.VITE_API_URL?.replace(/\/+$/, "");
const appBasePath = import.meta.env.BASE_URL;
const adminPath = `${appBasePath}admin`;
const imagePath = (filename) => `${appBasePath}images/${filename}`;

const request = async (path, { token, ...options } = {}) => {
  if (!apiBaseUrl) {
    throw new Error("The student portal is not connected. Configure VITE_API_URL to enable sign-in and class management.");
  }
  let response;
  try {
    response = await fetch(`${apiBaseUrl}/api${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options?.headers,
      },
    });
  } catch {
    throw new Error("Can’t reach the class service. Check that the API and Google Sheets integration are configured, then try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `The class service returned an error (${response.status}). Check the API and Google Sheets integration.`);
  }
  return data;
};

const formatDate = (date) => new Date(date).toLocaleDateString(undefined, {
  month: "short", day: "numeric", year: "numeric",
});

const classSchedule = [
  { title: "6 ශ්‍රේණිය", day: "සෙනසුරාදා", time: "ප.ව. 3.00 – 5.00" },
  { title: "7 ශ්‍රේණිය", day: "සෙනසුරාදා", time: "පෙ.ව. 10.30 – 12.30" },
  { title: "8 ශ්‍රේණිය", day: "සෙනසුරාදා", time: "ප.ව. 1.00 – 3.00" },
  { title: "9 ශ්‍රේණිය", day: "සඳුදා", time: "ප.ව. 2.30 – 5.30" },
  { title: "10 ශ්‍රේණිය", day: "අඟහරුවාදා", time: "ප.ව. 2.30 – 5.00" },
  { title: "11 Theory", day: "ඉරිදා", time: "ප.ව. 1.00 – 3.30" },
  { title: "11 Paper Class", group: "1 කණ්ඩායම", day: "ඉරිදා", time: "ප.ව. 3.30 – 5.30" },
  { title: "11 Paper Class", group: "2 කණ්ඩායම", day: "සඳුදා", time: "ප.ව. 5.00 – 7.00" },
];

const classFeatures = [
  {
    title: "වර්ණවත් නිබන්ධන",
    description: "සෑම ඒකකයටම වර්ණවත් මුද්‍රිත නිබන්ධන ලබා දීම.",
    icon: FileText,
    image: imagePath("science-notes.png"),
  },
  {
    title: "සම්පූර්ණ විෂය නිර්දේශ ආවරණය",
    description: "අවසාන වාර විභාගයට පෙර විෂය නිර්දේශය සම්පූර්ණයෙන් අවසන් කිරීම.",
    icon: BookMarked,
  },
  {
    title: "ස්වයං සටහන් සහ රූප සටහන්",
    description: "සෑම ඒකකයකම සටහන් අතින් ලියවීම සහ රූප සටහන් අතින් ඇන්දවීම.",
    icon: NotebookPen,
  },
  {
    title: "ඒකක පරීක්ෂණ සහ ඇගයීම්",
    description: "සෑම ඒකකයක් අවසානයේදීම ඒකක පරීක්ෂණයක් පවත්වා එහි ලකුණු ලබා දීම.",
    icon: ClipboardCheck,
  },
  {
    title: "ප්‍රායෝගික සහ ඩිජිටල් ඉගෙනීම",
    description: "විද්‍යාගාර පරීක්ෂණ හා නවීන ශ්‍රව්‍ය දෘශ්‍ය පහසුකම්.",
    icon: FlaskConical,
  },
  {
    title: "සුවපහසු පරිසරය",
    description: "වායු සමනය කළ සුවපහසු පන්ති කාමරයක ඉගෙනීමේ අවස්ථාව.",
    icon: Wind,
  },
  {
    title: "නවීන ප්‍රතිසංස්කරණ",
    description: "නව අධ්‍යාපන ප්‍රතිසංස්කරණ ක්‍රමවේද අනුව ඉගැන්වීම.",
    icon: RefreshCw,
  },
  {
    title: "පුද්ගලික මඟපෙන්වීම",
    description: "සෑම සිසුවෙකු කෙරෙහිම පුද්ගලික අවධානය.",
    icon: UserRound,
  },
];

const getInitialPage = () => window.location.pathname.replace(/\/+$/, "") === adminPath.replace(/\/+$/, "") ? "admin" : "home";

function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem("science-sheets-session") || "null"); }
    catch { return null; }
  });
  const [theme, setTheme] = useState(() => localStorage.getItem("science-theme") === "dark" ? "dark" : "light");
  const [page, setPage] = useState(getInitialPage);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [courses, setCourses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [testResults, setTestResults] = useState([]);
  const [students, setStudents] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [showResultForm, setShowResultForm] = useState(false);
  const [showStudentForm, setShowStudentForm] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("science-theme", theme);
  }, [theme]);

  useEffect(() => {
    const handlePopState = () => {
      setPage(getInitialPage());
      setMobileMenu(false);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const go = (nextPage) => {
    const nextPath = nextPage === "admin" ? adminPath : appBasePath;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ page: nextPage }, "", nextPath);
    }
    setPage(nextPage);
    setMobileMenu(false);
    setNotice("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const refresh = async (token = session?.token) => {
    if (!apiBaseUrl) {
      setCourses([]);
      setEnrollments([]);
      setTestResults([]);
      setStudents([]);
      return;
    }
    try {
      const courseData = await request("/courses");
      setCourses(courseData);
      if (!token) {
        setEnrollments([]);
        return;
      }
      const enrollmentData = await request("/enrollments/mine", { token });
      setEnrollments(enrollmentData);
      if (session?.user?.role === "admin") {
        setStudents(await request("/admin/students", { token }));
        setTestResults([]);
      } else {
        setTestResults(await request("/student/results", { token }));
        setStudents([]);
      }
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  useEffect(() => {
    if (["courses", "dashboard", "classes", "admin", "portal"].includes(page) || session?.token) {
      refresh();
    }
  }, [session?.token, page]);

  const stats = useMemo(() => ({
    enrolled: enrollments.length,
    upcoming: enrollments.filter((item) => item.course?.nextClass && new Date(item.course.nextClass) >= new Date()).length,
  }), [enrollments]);

  const authenticate = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    try {
      const result = await request("/auth/login", { method: "POST", body: JSON.stringify(payload) });
      setSession(result);
      localStorage.setItem("science-sheets-session", JSON.stringify(result));
      const requestedAdmin = window.location.pathname.replace(/\/+$/, "") === adminPath.replace(/\/+$/, "");
      const nextPage = requestedAdmin && result.user.role === "admin" ? "admin" : "dashboard";
      if (requestedAdmin && result.user.role !== "admin") {
        window.history.replaceState(null, "", appBasePath);
        setNotice("Admin access is only available to administrator accounts.");
      } else {
        setNotice("Welcome back!");
      }
      setPage(nextPage);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const signOut = () => {
    localStorage.removeItem("science-sheets-session");
    setSession(null);
    if (window.location.pathname.replace(/\/+$/, "") === adminPath.replace(/\/+$/, "")) {
      window.history.replaceState(null, "", appBasePath);
    }
    setPage("home");
    setNotice("You’ve been signed out.");
  };

  const enroll = async (courseId) => {
    setError("");
    setBusy(true);
    try {
      await request("/enrollments", { token: session.token, method: "POST", body: JSON.stringify({ courseId }) });
      await refresh();
      setNotice("You’re enrolled! Your class is now in your dashboard.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const createCourse = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await request("/admin/courses", { token: session.token, method: "POST", body: JSON.stringify(payload) });
      await refresh();
      setShowCourseForm(false);
      setNotice("The new class has been published.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const createStudent = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await request("/admin/students", {
        token: session.token,
        method: "POST",
        body: JSON.stringify(payload),
      });
      await refresh();
      setShowStudentForm(false);
      setNotice("Student login created. Share the username and password with the student privately.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const createTestResult = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await request("/admin/test-results", {
        token: session.token,
        method: "POST",
        body: JSON.stringify(payload),
      });
      await refresh();
      setShowResultForm(false);
      setNotice("The student’s test result has been recorded.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const isAdmin = session?.user?.role === "admin";
  const navItems = session
    ? [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { id: "classes", label: "My classes", icon: BookOpen },
      { id: "courses", label: "Explore classes", icon: FlaskConical },
      { id: "features", label: "Features", icon: Sparkles },
      ...(isAdmin ? [{ id: "admin", label: "Admin", icon: Users }] : []),
      ...(!isAdmin ? [{ id: "portal", label: "Student Portal", icon: TrendingUp }] : []),
    ]
    : [];

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); go("home"); }}>
          <span className="brand-mark"><img src={imagePath("nexio-academy.png")} alt="Nexio Academy" /></span>
          <span className="brand-name">Science with <b>Dulan Malaka</b></span>
        </a>
        <button className="mobile-menu-toggle" aria-label="Toggle navigation" onClick={() => setMobileMenu(!mobileMenu)}>
          {mobileMenu ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav className={`top-nav ${mobileMenu ? "open" : ""}`}>
          {session ? navItems.map(({ id, label }) => (
            <button key={id} className={`nav-link ${page === id ? "active" : ""}`} onClick={() => go(id)}>{label}</button>
          )) : (
            <>
              <button className="nav-link" onClick={() => go("courses")}>Classes</button>
              <button className={`nav-link ${page === "features" ? "active" : ""}`} onClick={() => go("features")}>Features</button>
              <a className="nav-link" href="#about" onClick={() => setMobileMenu(false)}>About</a>
              <button className="nav-link" onClick={() => go("auth")}>Student Portal</button>
            </>
          )}
          {session ? (
            <button className="profile-button" onClick={signOut} title="Sign out">
              <span className="avatar">{session.user.name?.[0]?.toUpperCase() || "S"}</span>
              <span className="profile-name">{session.user.name}</span><LogOut size={15} />
            </button>
          ) : (
            <div className="auth-actions">
              <button className="nav-link" onClick={() => go("auth")}>Log in</button>
              <button className="button button-dark button-small" onClick={() => go("auth")}>Join a class <ChevronRight size={15} /></button>
            </div>
          )}
          <button
            className="theme-toggle"
            type="button"
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            aria-pressed={theme === "dark"}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            <span>{theme === "dark" ? "Light theme" : "Dark theme"}</span>
          </button>
        </nav>
      </header>

      <main>
        {(notice || error) && (
          <div className={`notice ${error ? "notice-error" : ""}`} role="status">
            <span>{error || notice}</span>
            <button aria-label="Dismiss message" onClick={() => { setNotice(""); setError(""); }}><X size={16} /></button>
          </div>
        )}

        {page === "home" && <HomePage onExplore={() => go("courses")} onJoin={() => go("auth")} />}
        {page === "features" && <FeaturesPage onExplore={() => go("courses")} />}
        {(page === "auth" || (page === "admin" && !session)) && (
          <AuthPage
            onSubmit={authenticate}
            busy={busy}
            adminOnly={page === "admin"}
            apiConfigured={Boolean(apiBaseUrl)}
          />
        )}
        {page === "courses" && (
          <CoursesPage
            courses={courses}
            enrolledIds={new Set(enrollments.map((entry) => entry.course?._id))}
            signedIn={Boolean(session)}
            onJoin={() => go("auth")}
            onEnroll={enroll}
            busy={busy}
          />
        )}
        {page === "dashboard" && session && (
          <DashboardPage session={session} enrollments={enrollments} stats={stats} onNavigate={go} />
        )}
        {page === "classes" && session && <MyClasses enrollments={enrollments} onExplore={() => go("courses")} />}
        {page === "portal" && session && !isAdmin && <StudentPortal results={testResults} />}
        {page === "admin" && isAdmin && (
          <AdminPage
            courses={courses}
            students={students}
            onCreateStudent={() => setShowStudentForm(true)}
            onAdd={() => setShowCourseForm(true)}
            onRecordResult={() => setShowResultForm(true)}
          />
        )}
        {page === "admin" && session && !isAdmin && (
          <section className="content-page page-width">
            <div className="empty-state">
              <span className="empty-icon"><Users size={28} /></span>
              <h2>Admin access required</h2>
              <p>This page is only available to administrator accounts.</p>
              <button className="button button-dark" onClick={() => go("dashboard")}>Go to dashboard</button>
            </div>
          </section>
        )}
        {session && !["dashboard", "classes", "courses", "portal", "admin"].includes(page) && (
          <div className="page-footer-space" />
        )}
      </main>

      {showStudentForm && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowStudentForm(false); }}>
          <form className="modal-card" onSubmit={createStudent}>
            <div className="modal-heading"><div><p className="eyebrow">STUDENT PORTAL</p><h2>Create student login</h2></div>
              <button type="button" className="icon-button" aria-label="Close" onClick={() => setShowStudentForm(false)}><X size={20} /></button>
            </div>
            <label>Student name<input name="name" required maxLength="80" autoComplete="off" /></label>
            <div className="form-grid">
              <label>Username<input name="username" required minLength="3" maxLength="32" pattern="[A-Za-z0-9._-]+" autoComplete="off" /></label>
              <label>Email (optional)<input name="email" type="email" autoComplete="off" /></label>
            </div>
            <label>Temporary password<input name="password" type="password" required minLength="12" maxLength="72" autoComplete="new-password" /></label>
            <label>Enroll in class (optional)<select name="courseId" defaultValue=""><option value="">Do not enroll yet</option>
              {courses.map((course) => <option key={course._id} value={course._id}>{course.title}</option>)}
            </select></label>
            <p className="page-intro">The password is hashed before it is saved. Share the temporary password with the student privately.</p>
            <button className="button button-dark modal-submit" disabled={busy}>{busy ? "Creating…" : "Create student login"} <ChevronRight size={16} /></button>
          </form>
        </div>
      )}

      {showCourseForm && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCourseForm(false); }}>
          <form className="modal-card" onSubmit={createCourse}>
            <div className="modal-heading"><div><p className="eyebrow">ADMIN TOOLS</p><h2>Publish a class</h2></div>
              <button type="button" className="icon-button" aria-label="Close" onClick={() => setShowCourseForm(false)}><X size={20} /></button>
            </div>
            <label>Class name<input name="title" required placeholder="e.g. Grade 10 Science" /></label>
            <div className="form-grid">
              <label>Grade or level<input name="grade" required placeholder="Grade 10" /></label>
              <label>Class format<select name="format"><option>In person</option><option>Online</option><option>Hybrid</option></select></label>
            </div>
            <div className="form-grid">
              <label>Day and time<input name="schedule" required placeholder="Saturday · 9:00 AM" /></label>
              <label>Next class date<input name="nextClass" type="datetime-local" /></label>
            </div>
            <label>Short description<textarea name="description" rows="3" placeholder="What will students learn?" /></label>
            <button className="button button-dark modal-submit" disabled={busy}>{busy ? "Publishing…" : "Publish class"} <ChevronRight size={16} /></button>
          </form>
        </div>
      )}

      {showResultForm && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowResultForm(false); }}>
          <form className="modal-card" onSubmit={createTestResult}>
            <div className="modal-heading"><div><p className="eyebrow">STUDENT PORTAL</p><h2>Record a test result</h2></div>
              <button type="button" className="icon-button" aria-label="Close" onClick={() => setShowResultForm(false)}><X size={20} /></button>
            </div>
            <label>Student<select name="studentId" required defaultValue=""><option value="" disabled>Select a student</option>
              {students.map((student) => <option key={student._id} value={student._id}>{student.name} · {student.username}</option>)}
            </select></label>
            <label>Class<select name="courseId" required defaultValue=""><option value="" disabled>Select a class</option>
              {courses.map((course) => <option key={course._id} value={course._id}>{course.title}</option>)}
            </select></label>
            <label>Test name<input name="title" required maxLength="120" placeholder="e.g. Unit 3 assessment" /></label>
            <div className="form-grid">
              <label>Score<input name="score" type="number" min="0" step="any" required /></label>
              <label>Maximum score<input name="maxScore" type="number" min="0.01" step="any" required /></label>
            </div>
            <label>Test date<input name="testDate" type="date" required /></label>
            <label>Teacher’s note<textarea name="remarks" rows="3" maxLength="500" placeholder="Optional feedback for the student" /></label>
            <button className="button button-dark modal-submit" disabled={busy || !students.length || !courses.length}>
              {busy ? "Saving…" : "Save test result"} <ChevronRight size={16} />
            </button>
          </form>
        </div>
      )}

      {!session && page !== "auth" && <Footer />}
    </div>
  );
}

function HomePage({ onExplore, onJoin }) {
  useEffect(() => {
    const revealItems = document.querySelectorAll("[data-reveal]");
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || !("IntersectionObserver" in window)
    ) {
      revealItems.forEach((item) => item.classList.add("is-visible"));
      return undefined;
    }

    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14 });

    revealItems.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <section className="hero page-width">
        <div className="hero-copy" data-reveal>
          <div className="pill sinhala"><span className="pill-dot" /> පැහැදිලිව • ප්‍රායෝගිකව • විශ්වාසයෙන්</div>
          <h1>Nexio Science<br />with<br /><span>Dulan Malaka</span></h1>
          <p className="sinhala">විද්‍යාව නිවැරදිව, පැහැදිලිව සහ ප්‍රායෝගිකව ඉගෙන ගනිමු. වසර 26කට අධික අත්දැකීම් සමඟ ඔබේ දරුවාගේ ජයග්‍රහණයට මඟ පෙන්වමු.<span className="hero-location">Nexio Academy - Galle</span></p>
          <div className="hero-actions">
            <button className="button button-dark sinhala" onClick={onExplore}>පන්ති බලන්න <ChevronRight size={17} /></button>
            <button className="button button-light sinhala" onClick={onJoin}>Student portal login</button>
          </div>
          <div className="hero-note sinhala"><span className="note-icon"><Sparkles size={16} /></span> දැනුමෙන් පිරි අනාගතයකට අදම පියවරක්</div>
        </div>
        <div className="hero-photo-stage" data-reveal>
          <div className="photo-glow photo-glow-one" />
          <div className="photo-glow photo-glow-two" />
          <div className="teacher-photo-cutout">
            <img src={imagePath("dulan-malaka.png")} alt="විද්‍යා දේශක දුලාන් මාලක මහතා" />
          </div>
          <div className="photo-badge photo-badge-top"><span className="badge-icon"><GraduationCap size={19} /></span><span className="sinhala"><b>අත්දැකීම්</b><small>වසර 26කට අධික</small></span></div>
          <div className="photo-badge photo-badge-bottom"><span className="badge-icon badge-icon-coral"><BookOpen size={18} /></span><span className="sinhala"><b>විද්‍යාව</b><small>පැහැදිලිව හා ප්‍රායෝගිකව</small></span></div>
        </div>
      </section>

      <section className="value-strip page-width sinhala" data-reveal>
        <div><span className="value-icon"><BookOpen size={19} /></span><span><b>වසර 26කට අධික</b><small>ඉගැන්වීමේ පළපුරුද්ද</small></span></div>
        <div><span className="value-icon value-icon-peach"><GraduationCap size={19} /></span><span><b>වසර 20ක</b><small>සාමාන්‍ය පෙළ පිළිතුරු පත් පරීක්ෂණය</small></span></div>
        <div><span className="value-icon value-icon-lime"><FlaskConical size={19} /></span><span><b>6–11 ශ්‍රේණි</b><small>පාසල් ඉගැන්වීමේ පළපුරුද්ද</small></span></div>
      </section>

      <section className="home-classes page-width" id="about">
        <div className="section-heading sinhala" data-reveal><div><p className="eyebrow">ගුරුවරයා ගැන</p><h2>දැනුම, අත්දැකීම සහ<br className="desktop-break" /> කැපවීම එකම මඟක.</h2></div>
          <button className="text-button sinhala" onClick={onExplore}>පන්ති තොරතුරු බලන්න <ChevronRight size={16} /></button>
        </div>
        <div className="welcome-card sinhala" data-reveal>
          <div className="welcome-art"><Atom size={64} strokeWidth={1.1} /><span className="welcome-spark">✳</span></div>
          <div><h3>සිසු දරුවන්ගේ අනාගතයට මඟ පෙන්වන ප්‍රවීණ විද්‍යා දේශකයෙක්</h3><p>විද්‍යාව විෂයය නිවැරදිව, පැහැදිලිව සහ ප්‍රායෝගිකව උගන්වමින් වසර 26කට අධික කාලයක් පුරා සිසු සිසුවියන් විශාල සංඛ්‍යාවකට ජීවිතය ජය ගැනීමට මඟ පෙන්වූ ප්‍රවීණ විද්‍යා දේශකයෙකි.</p></div>
          <button className="round-arrow" aria-label="පන්ති බලන්න" onClick={onExplore}><ChevronRight size={21} /></button>
        </div>

        <div className="qualifications-heading sinhala" data-reveal>
          <p className="eyebrow">සුදුසුකම් සහ පළපුරුද්ද</p>
          <h2>විශිෂ්ට ඉගැන්වීමකට පදනම</h2>
        </div>
        <div className="qualification-grid sinhala">
          <article className="qualification-card qualification-card-teal" data-reveal>
            <span className="qualification-icon"><GraduationCap size={22} /></span>
            <h3>අධ්‍යාපන සුදුසුකම්</h3>
            <p>නිල්වලා ජාතික අධ්‍යාපන විද්‍යාපීඨයේ විද්‍යාව ශික්ෂණ විද්‍යා ඩිප්ලෝමාධාරියෙකි.</p>
          </article>
          <article className="qualification-card qualification-card-coral" data-reveal>
            <span className="qualification-icon"><BookOpen size={22} /></span>
            <h3>පාසල් ඉගැන්වීම් පළපුරුද්ද</h3>
            <p>ගාල්ලේ ප්‍රධානතම ජාතික පාසලක 6–11 ශ්‍රේණිවල විද්‍යාව විෂයය උගන්වා ඇත.</p>
          </article>
          <article className="qualification-card qualification-card-violet" data-reveal>
            <span className="qualification-icon"><Check size={22} /></span>
            <h3>විභාග පරීක්ෂණ පළපුරුද්ද</h3>
            <p>අ.පො.ස. (සාමාන්‍ය පෙළ) පිළිතුරු පත් පරීක්ෂකයෙකු ලෙස වසර 20ක පළපුරුද්දක් ඇත.</p>
          </article>
          <article className="qualification-card qualification-card-gold" data-reveal>
            <span className="qualification-icon"><Sparkles size={22} /></span>
            <h3>ජාතික මට්ටමේ සම්පත් දායකත්වය</h3>
            <p>අධ්‍යාපන අමාත්‍යාංශයේ සහ ජාතික අධ්‍යාපන ආයතනයේ සම්පත් දායකයෙකු ලෙස සේවය කරයි.</p>
          </article>
          <article className="qualification-card qualification-card-blue" data-reveal>
            <span className="qualification-icon"><Users size={22} /></span>
            <h3>ගුරු පුහුණු සම්පත් දායකත්වය</h3>
            <p>නව අධ්‍යාපන ප්‍රතිසංස්කරණ යටතේ ගාල්ල කලාපයේ විද්‍යාව ගුරුවරුන් පුහුණු කිරීමේ සම්පත් දායකයෙකු ලෙස ක්‍රියා කරයි.</p>
          </article>
          <article className="qualification-card qualification-card-green" data-reveal>
            <span className="qualification-icon"><FlaskConical size={22} /></span>
            <h3>විශිෂ්ට ඉගැන්වීමේ ඉතිහාසය</h3>
            <p>වසර 26කට අධික කාලයක් පුරා සිසු සිසුවියන් විශාල සංඛ්‍යාවකට විෂය කරුණු නිවැරදිව උගන්වා ඇති පළපුරුද්දක් ඇත.</p>
          </article>
        </div>

        <section className="about-contact sinhala" aria-label="ලිපිනය සහ විමසීම්" data-reveal>
          <div className="about-contact-intro">
            <p className="eyebrow">VISIT OR GET IN TOUCH</p>
            <h2>අප හා සම්බන්ධ වන්න</h2>
          </div>
          <a className="about-contact-item about-contact-map-link" href="https://maps.app.goo.gl/vzzt5MZyDzkBoEMf9" target="_blank" rel="noopener noreferrer">
            <span className="about-contact-icon"><MapPin size={20} /></span>
            <div>
              <h3>ලිපිනය</h3>
              <p>Nexio Academy, වක්වැල්ල පාර, ගාල්ල.<br />(සංඝමිත්ත විද්‍යාලය ඉදිරිපිට)</p>
              <span className="about-contact-map-hint">Google Maps හි බලන්න ↗</span>
            </div>
          </a>
          <a className="about-contact-item about-contact-link" href="https://wa.me/94716284119" target="_blank" rel="noopener noreferrer">
            <span className="about-contact-icon"><MessageCircle size={20} /></span>
            <span>
              <h3>විමසීම් / WhatsApp</h3>
              <p>0716 284 119</p>
            </span>
          </a>
        </section>
      </section>
    </>
  );
}

function AuthPage({ onSubmit, busy, adminOnly = false, apiConfigured }) {
  return (
    <section className="auth-layout page-width">
      <div className="auth-aside">
        <div className="pill"><span className="pill-dot" /> {adminOnly ? "TEACHER ACCESS" : "YOUR SCIENCE JOURNEY"}</div>
        <h1>{adminOnly ? <>Manage classes<br />and guide students<br />with <span>confidence.</span></> : <>Every great<br />discovery starts<br />with <span>you.</span></>}</h1>
        <p>{adminOnly ? "Sign in with your administrator account to manage classes and student results." : "Use the username and password provided by your teacher to access your classes and results."}</p>
        <div className="auth-aside-art"><Atom size={103} strokeWidth={1} /><span>✦</span></div>
      </div>
      <form className="auth-card" onSubmit={onSubmit}>
        <p className="eyebrow">{adminOnly ? "ADMIN ACCESS" : "STUDENT PORTAL"}</p>
        <h2>{adminOnly ? "Admin sign in" : "Log in to your account"}</h2>
        <p className="auth-subtitle">{adminOnly ? "Use your administrator account to continue." : "Your classes are just a moment away."}</p>
        <label>Username or email<input name="identifier" autoComplete="username" required placeholder="Enter your username or email" /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required placeholder="Enter your password" /></label>
        <button className="button button-dark auth-submit" disabled={busy || !apiConfigured}>
          {busy ? "Please wait…" : apiConfigured ? "Log in" : "Portal unavailable"} <ChevronRight size={17} />
        </button>
        {!apiConfigured
          ? <p className="auth-hint" role="status"><CircleHelp size={14} /> The student portal needs a separately hosted API. Contact the site administrator.</p>
          : !adminOnly && <p className="auth-hint"><CircleHelp size={14} /> Your teacher can create or reset your student login.</p>}
      </form>
    </section>
  );
}

function CoursesPage({ courses, enrolledIds, signedIn, onJoin, onEnroll, busy }) {
  return (
    <section className="content-page page-width">
      <div className="page-title-row"><div><p className="eyebrow">FIND YOUR NEXT CLASS</p><h1>Classes &amp; weekly schedule</h1><p className="page-intro">Find your grade’s lesson day and time.</p></div>
        <span className="class-count">{courses.length || classSchedule.length} weekly sessions</span>
      </div>
      <section className="schedule-section" aria-labelledby="schedule-heading">
        <div className="schedule-heading"><div><p className="eyebrow">WEEKLY TIMETABLE</p><h2 id="schedule-heading">පන්ති කාලසටහන</h2></div></div>
        <div className="schedule-grid">
          {courses.length ? courses.map((course) => {
            const [day, time] = (course.schedule || "Schedule to be announced").split(" · ");
            const enrolled = enrolledIds.has(course._id);
            return <article className="schedule-card" key={course._id}>
              <div className="schedule-card-top"><h3>{course.title}</h3></div>
              <p className="schedule-day">{day}</p>
              <p className="schedule-time">{time || "Schedule to be announced"}</p>
              <button className={`button ${enrolled ? "button-success" : "button-dark"} schedule-action`} disabled={enrolled || busy} onClick={() => signedIn ? onEnroll(course._id) : onJoin()}>
                {enrolled ? <><Check size={15} /> Enrolled</> : signedIn ? <>Join this class <ChevronRight size={15} /></> : <>Sign in to join <ChevronRight size={15} /></>}
              </button>
            </article>;
          }) : classSchedule.map(({ title, group, day, time }) => (
            <article className="schedule-card" key={`${title}-${group || "regular"}`}>
              <div className="schedule-card-top"><h3>{title}</h3>{group && <span className="schedule-group">{group}</span>}</div>
              <p className="schedule-day">{day}</p>
              <p className="schedule-time">{time}</p>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function FeaturesPage({ onExplore }) {
  return (
    <section className="content-page page-width features-page">
      <header className="features-heading">
        <span className="features-mark"><GraduationCap size={24} /></span>
        <p className="eyebrow">SCIENCE WITH DULAN MALAKA</p>
        <h1>පන්තියේ සුවිශේෂිතා</h1>
        <p>දරුවන්ට විද්‍යාව පහසුවෙන්, ප්‍රායෝගිකව සහ විශ්වාසයෙන් ඉගෙනීමට අවශ්‍ය සියල්ල එකම තැනක.</p>
      </header>
      <div className="feature-grid">
        {classFeatures.map(({ title, description, icon: Icon, image }, index) => (
          <article className={`feature-card feature-card-${index % 4}${image ? " feature-card-materials" : ""}`} key={title}>
            <span className="feature-icon"><Icon size={22} strokeWidth={1.8} /></span>
            <span className="feature-number">{String(index + 1).padStart(2, "0")}</span>
            <h2>{title}</h2>
            <p>{description}</p>
            {image &&             <img className="feature-materials-image" src={image} alt="වර්ණවත් විද්‍යා නිබන්ධන සහ සටහන්" loading="lazy" />}
          </article>
        ))}
      </div>
      <div className="features-cta">
        <div><h2>ඔබේ ශ්‍රේණියට අදාළ පන්තිය බලන්න</h2><p>සතියේ පන්ති වේලාවන් සහ තොරතුරු මෙතැනින් දැනගන්න.</p></div>
        <button className="button button-dark sinhala" onClick={onExplore}>පන්ති කාලසටහන බලන්න <ChevronRight size={17} /></button>
      </div>
    </section>
  );
}

function DashboardPage({ session, enrollments, stats, onNavigate }) {
  return (
    <section className="dashboard-page page-width">
      <div className="dashboard-greeting"><div><p className="eyebrow">{session.user.role === "admin" ? "TEACHER DASHBOARD" : "YOUR LEARNING SPACE"}</p>
        <h1>{greeting()}, {session.user.name.split(" ")[0]} <span className="wave">✳</span></h1>
        <p className="page-intro">A little progress each day adds up to big discoveries.</p></div>
        <div className="date-chip"><CalendarDays size={16} /> {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</div>
      </div>
      <div className="stats-grid">
        <div className="stat-card"><span className="stat-icon"><BookOpen size={20} /></span><div><small>My classes</small><strong>{stats.enrolled}</strong></div><span className="stat-caption">Keep learning</span></div>
        <div className="stat-card"><span className="stat-icon stat-icon-peach"><CalendarDays size={20} /></span><div><small>Upcoming sessions</small><strong>{stats.upcoming}</strong></div><span className="stat-caption">On your schedule</span></div>
        <div className="stat-card stat-card-note"><span className="note-star">✳</span><div><small>Today’s reminder</small><strong>Stay curious.</strong></div><span className="stat-caption">You’re doing great</span></div>
      </div>
      <div className="dashboard-lower">
        <div className="panel classes-panel"><div className="panel-heading"><div><p className="eyebrow">KEEP IT UP</p><h2>Your classes</h2></div><button className="text-button" onClick={() => onNavigate("classes")}>View all <ChevronRight size={15} /></button></div>
          {enrollments.length ? enrollments.slice(0, 3).map(({ course }, index) => course && <div className="compact-course" key={course._id}>
            <div className={`compact-icon compact-icon-${index % 3}`}><Atom size={20} /></div><div className="compact-details"><b>{course.title}</b><small>{course.schedule || "Schedule to be announced"}</small></div><ChevronRight size={17} className="compact-arrow" />
          </div>) : <div className="panel-empty"><span className="empty-icon small"><BookOpen size={20} /></span><p>You haven’t joined a class yet.</p><button className="text-button" onClick={() => onNavigate("courses")}>Explore classes <ChevronRight size={14} /></button></div>}
        </div>
        <div className="panel next-panel"><div className="panel-heading"><div><p className="eyebrow">YOUR NEXT STEP</p><h2>Keep exploring</h2></div></div>
          <div className="next-card-art"><Sparkles size={30} /><span>Every question<br />opens a new door.</span></div>
          <p className="next-card-copy">Find a class, try something new, and keep building your science confidence.</p>
          <button className="button button-dark full-button" onClick={() => onNavigate("courses")}>Explore classes <ChevronRight size={16} /></button>
        </div>
      </div>
    </section>
  );
}

function StudentPortal({ results }) {
  const percentages = results.map((result) => (result.score / result.maxScore) * 100);
  const average = percentages.length
    ? Math.round(percentages.reduce((total, percentage) => total + percentage, 0) / percentages.length)
    : null;
  const latest = percentages.length ? Math.round(percentages[percentages.length - 1]) : null;
  const points = percentages.map((percentage, index) => {
    const x = percentages.length === 1 ? 50 : 8 + (index / (percentages.length - 1)) * 84;
    const y = 44 - (percentage / 100) * 36;
    return `${x},${y}`;
  }).join(" ");

  return (
    <section className="portal-page page-width">
      <div className="page-title-row">
        <div><p className="eyebrow">YOUR LEARNING JOURNEY</p><h1>Student Portal</h1>
          <p className="page-intro">Review your test results and follow your progress over time.</p></div>
      </div>
      <div className="stats-grid portal-stats">
        <div className="stat-card"><span className="stat-icon"><TrendingUp size={20} /></span><div><small>Average score</small><strong>{average === null ? "—" : `${average}%`}</strong></div><span className="stat-caption">Across recorded tests</span></div>
        <div className="stat-card"><span className="stat-icon stat-icon-peach"><Check size={20} /></span><div><small>Tests recorded</small><strong>{results.length}</strong></div><span className="stat-caption">Keep up the good work</span></div>
        <div className="stat-card stat-card-note"><span className="note-star">✳</span><div><small>Latest result</small><strong>{latest === null ? "Not yet available" : `${latest}%`}</strong></div><span className="stat-caption">Your most recent test</span></div>
      </div>
      <div className="panel portal-progress-panel">
        <div className="panel-heading"><div><p className="eyebrow">YOUR PROGRESSION</p><h2>Test score trend</h2></div></div>
        {results.length ? (
          <>
            <div className="progress-chart">
              <div className="chart-labels" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
              <svg viewBox="0 0 100 50" role="img" aria-label="Progress chart showing percentage scores for tests from oldest to newest">
                <line x1="7" y1="8" x2="94" y2="8" />
                <line x1="7" y1="26" x2="94" y2="26" />
                <line x1="7" y1="44" x2="94" y2="44" />
                {results.length > 1 && <polyline className="progress-line" points={points} />}
                {percentages.map((percentage, index) => {
                  const x = percentages.length === 1 ? 50 : 8 + (index / (percentages.length - 1)) * 84;
                  const y = 44 - (percentage / 100) * 36;
                  return <circle key={results[index]._id} cx={x} cy={y} r="1.8" />;
                })}
              </svg>
            </div>
            <div className="chart-caption"><span>{formatDate(results[0].testDate)}</span><span>{formatDate(results[results.length - 1].testDate)}</span></div>
          </>
        ) : (
          <div className="portal-empty">
            <span className="empty-icon"><TrendingUp size={26} /></span>
            <h3>No test results yet</h3>
            <p>Your teacher’s recorded scores and progress will appear here.</p>
          </div>
        )}
      </div>
      <div className="panel portal-results-panel">
        <div className="panel-heading"><div><p className="eyebrow">ASSESSMENT HISTORY</p><h2>Your test results</h2></div></div>
        {results.length ? (
          <div className="table-scroll">
            <table className="test-results-table">
              <thead><tr><th>Test</th><th>Class</th><th>Date</th><th>Score</th><th>Result</th></tr></thead>
              <tbody>{[...results].reverse().map((result) => (
                <tr key={result._id}>
                  <td><b>{result.title}</b>{result.remarks && <small className="result-remarks">{result.remarks}</small>}</td>
                  <td>{result.course?.title || "Class"}</td>
                  <td>{formatDate(result.testDate)}</td>
                  <td>{result.score} / {result.maxScore}</td>
                  <td><span className="result-pill">{Math.round((result.score / result.maxScore) * 100)}%</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="portal-table-empty">Once a test result is recorded, it will be listed here.</p>}
      </div>
    </section>
  );
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function MyClasses({ enrollments, onExplore }) {
  return <section className="content-page page-width"><div className="page-title-row"><div><p className="eyebrow">YOUR LEARNING PLAN</p><h1>My classes</h1><p className="page-intro">Everything you’re learning, all in one place.</p></div></div>
    {enrollments.length ? <div className="course-grid">{enrollments.map(({ course, createdAt }) => course && <article className="course-card" key={course._id}>
      <div className="course-art"><span className="course-grade">{course.grade}</span><Atom size={50} strokeWidth={1.3} /></div><div className="course-body">
        <span className="course-format">ENROLLED · {formatDate(createdAt)}</span><h3>{course.title}</h3><p>{course.description || "Keep showing up, keep asking questions, and keep learning."}</p>
        <div className="course-meta"><span><CalendarDays size={15} />{course.schedule || "Schedule to be announced"}</span></div>
        {course.nextClass && <div className="next-session"><span>Next class</span><b>{formatDate(course.nextClass)}</b></div>}
      </div></article>)}</div> : <div className="empty-state"><span className="empty-icon"><BookOpen size={28} /></span><h2>Your learning journey starts here</h2><p>Once you join a class, you’ll find its schedule and details right here.</p><button className="button button-dark" onClick={onExplore}>Explore classes <ChevronRight size={16} /></button></div>}
  </section>;
}

function AdminPage({ courses, students, onCreateStudent, onAdd, onRecordResult }) {
  return <section className="content-page page-width"><div className="page-title-row"><div><p className="eyebrow">TEACHER TOOLS</p><h1>Class management</h1><p className="page-intro">Manage published classes and see your student community.</p></div>
    <div className="admin-actions">
      <button className="button button-light" onClick={onCreateStudent}><Users size={17} /> Create student login</button>
      <button className="button button-light" onClick={onRecordResult}><TrendingUp size={17} /> Record test result</button>
      <button className="button button-dark" onClick={onAdd}><Plus size={17} /> Publish a class</button>
    </div></div>
    <div className="admin-stats"><div className="stat-card"><span className="stat-icon"><FlaskConical size={20} /></span><div><small>Published classes</small><strong>{courses.length}</strong></div></div><div className="stat-card"><span className="stat-icon stat-icon-peach"><Users size={20} /></span><div><small>Student accounts</small><strong>{students.length}</strong></div></div></div>
    <div className="panel admin-table-panel"><div className="panel-heading"><div><p className="eyebrow">YOUR CONTENT</p><h2>Published classes</h2></div><ChevronDown size={18} /></div>
      {courses.length ? <div className="table-scroll"><table><thead><tr><th>Class</th><th>Level</th><th>Schedule</th><th>Format</th></tr></thead><tbody>{courses.map((course) => <tr key={course._id}><td><b>{course.title}</b></td><td>{course.grade}</td><td>{course.schedule || "—"}</td><td><span className="table-tag">{course.format || "In person"}</span></td></tr>)}</tbody></table></div> : <div className="table-empty">No published classes yet. Add your first class to get started.</div>}
    </div>
    <div className="panel admin-table-panel"><div className="panel-heading"><div><p className="eyebrow">STUDENT PORTAL</p><h2>Student logins</h2></div></div>
      {students.length ? <div className="table-scroll"><table><thead><tr><th>Student</th><th>Username</th><th>Email</th></tr></thead><tbody>{students.map((student) => <tr key={student._id}><td><b>{student.name}</b></td><td>{student.username}</td><td>{student.email || "—"}</td></tr>)}</tbody></table></div> : <div className="table-empty">No student accounts yet. Create a login for each student.</div>}
    </div>
    <div className="admin-tip"><span className="note-icon"><CircleHelp size={16} /></span><p>Student accounts are created through sign-up. Admin access is only available to accounts configured by the site owner.</p></div>
  </section>;
}

function Footer() {
  return <footer className="site-footer"><div className="footer-inner page-width"><a className="brand footer-brand" href="#"><span className="brand-mark"><img src={imagePath("nexio-academy.png")} alt="Nexio Academy" /></span><span className="brand-name">Science with <b>Dulan Malaka</b></span></a><span className="sinhala">දැනුමෙන් පිරි අනාගතයකට ✳</span></div></footer>;
}

export default App;
