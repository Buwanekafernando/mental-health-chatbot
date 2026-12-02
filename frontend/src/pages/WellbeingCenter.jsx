import { useMemo, useState } from "react";
import { SUPPORT_CATEGORIES, SUPPORT_MESSAGES } from "../data/supportMessages";

const WellbeingCenter = () => {
    const [selectedCategory, setSelectedCategory] = useState("all");
    const visibleMessages = useMemo(
        () => selectedCategory === "all"
            ? SUPPORT_MESSAGES
            : SUPPORT_MESSAGES.filter((item) => item.category === selectedCategory),
        [selectedCategory],
    );

    return (
        <div className="page-stack">
            <header className="page-heading">
                <p className="eyebrow">STUDENT WELL-BEING</p>
                <h1>Well-being Center</h1>
                <p>Browse practical, predefined reminders for a balanced study routine.</p>
            </header>

            <div className="category-filters" aria-label="Support message categories">
                <button className={selectedCategory === "all" ? "filter-button selected" : "filter-button"} onClick={() => setSelectedCategory("all")}>All</button>
                {SUPPORT_CATEGORIES.map((category) => (
                    <button
                        key={category.id}
                        className={selectedCategory === category.id ? "filter-button selected" : "filter-button"}
                        onClick={() => setSelectedCategory(category.id)}
                    >
                        {category.label}
                    </button>
                ))}
            </div>

            <section className="support-grid" aria-live="polite">
                {visibleMessages.map((item) => (
                    <article className="support-card" key={item.id}>
                        <p className="eyebrow">{SUPPORT_CATEGORIES.find((category) => category.id === item.category)?.label}</p>
                        <h2>{item.title}</h2>
                        <p>{item.message}</p>
                    </article>
                ))}
            </section>

            <aside className="support-resources">
                <h2>Support resources</h2>
                <p>FocusMind is a study productivity tool, not a mental health treatment service or a replacement for professional support.</p>
                <p>If you need help, consider speaking with someone you trust or a qualified professional. If you are in immediate danger, contact local emergency services.</p>
            </aside>
        </div>
    );
};

export default WellbeingCenter;
