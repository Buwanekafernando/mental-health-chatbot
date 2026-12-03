import { useContext } from "react";
import { Link } from "react-router-dom";
import CameraEmotion from "../components/CameraEmotion";
import AuthContext from "../context/AuthContext";
import NotificationPreferences from "../components/NotificationPreferences";

const EmptyState = ({ title, children }) => (
    <section className="empty-state">
        <h2>{title}</h2>
        <p>{children}</p>
    </section>
);

const SummaryCard = ({ title, description }) => (
    <article className="summary-placeholder">
        <h2>{title}</h2>
        <p>{description}</p>
        <span className="availability-label">Not available yet</span>
    </article>
);

export const Dashboard = () => {
    const { user } = useContext(AuthContext);
    return <div className="page-stack">
        <section className="welcome-panel">
            <p className="eyebrow">STUDY PRODUCTIVITY</p>
            <h1>Welcome{user ? `, ${user}` : " to FocusMind"}</h1>
            <p>Build a study routine that leaves room for focus, breaks, and rest.</p>
            <Link className="primary-link" to="/focus">Open Focus Workspace</Link>
        </section>
        <section className="summary-grid" aria-label="Study overview">
            <SummaryCard title="Study time" description="Session summaries will appear after study sessions are implemented." />
            <SummaryCard title="Task progress" description="Task completion summaries are not available yet." />
            <SummaryCard title="Study sessions" description="Session history will be available in a later phase." />
            <SummaryCard title="Drowsiness monitoring" description="Optional experimental eye-closure indicators are available during a consented Focus Workspace session." />
        </section>
        <section className="reminder-panel">
            <h2>A healthy study reminder</h2>
            <p>Taking breaks is a normal part of studying. Consider stepping away from your screen for a moment.</p>
            <Link to="/wellbeing">Visit the Well-being Center</Link>
        </section>
    </div>;
};

export const FocusWorkspace = () => (
    <CameraEmotion />
);

export const TaskManager = () => (
    <div className="page-stack">
        <PageHeading title="Task Manager" description="A future home for academic tasks, subjects, priorities, due dates, and completion." />
        <EmptyState title="No task data yet">Task creation and editing have not been implemented. No sample tasks are shown.</EmptyState>
    </div>
);

export const StudyPlanner = () => (
    <div className="page-stack">
        <PageHeading title="Study Planner" description="Plan daily and weekly study schedules around your academic deadlines." />
        <EmptyState title="Your planner is not set up yet">Scheduling and deadline management are planned for a later phase.</EmptyState>
    </div>
);

export const StudyAnalytics = () => (
    <div className="page-stack">
        <PageHeading title="Study Analytics" description="Future reports will summarize study sessions, expression observations, drowsiness trends, and task progress." />
        <EmptyState title="Session analytics are not available yet">No chat-based charts or fabricated statistics are shown. Session-based reporting has not been implemented.</EmptyState>
    </div>
);

export const SessionHistory = () => (
    <div className="page-stack">
        <PageHeading title="Session History" description="Review completed study sessions when session storage is available." />
        <EmptyState title="No study sessions yet">Session records are not available because study sessions have not been implemented.</EmptyState>
    </div>
);

export const Settings = () => (
    <div className="page-stack">
        <PageHeading title="Settings" description="Manage temporary reminder, monitoring-quality and audio preferences for this application session." />
        <section className="content-card">
            <h2>Account</h2>
            <p>Signed in as the account shown in the top bar.</p>
        </section>
        <NotificationPreferences />
        <p className="privacy-note">Notification preferences are temporary and reset when the application reloads. Persistent preferences are planned for Phase 8.</p>
    </div>
);

const PageHeading = ({ title, description }) => (
    <header className="page-heading">
        <p className="eyebrow">FOCUSMIND</p>
        <h1>{title}</h1>
        <p>{description}</p>
    </header>
);
