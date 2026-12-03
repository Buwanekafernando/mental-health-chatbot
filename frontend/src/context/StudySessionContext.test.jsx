import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotificationProvider } from "./NotificationContext";
import { StudySessionProvider } from "./StudySessionContext";
import useStudySession from "../hooks/useStudySession";

function Probe() {
  const study = useStudySession();
  return <><p>Phase: {study.snapshot.phase}</p><p>Active seconds: {study.snapshot.record?.active_focus_seconds ?? 0}</p><button onClick={() => study.start({ mode: "stopwatch" })}>Start stopwatch</button></>;
}

const tree = (child) => <NotificationProvider><StudySessionProvider>{child}</StudySessionProvider></NotificationProvider>;

describe("app-level study session state", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("keeps elapsed session state while the page component is removed and restored", () => {
    vi.useFakeTimers();
    const view = render(tree(<Probe />));
    fireEvent.click(screen.getByRole("button", { name: "Start stopwatch" }));
    view.rerender(tree(null));
    act(() => vi.advanceTimersByTime(2000));
    view.rerender(tree(<Probe />));
    expect(screen.getByText("Phase: FOCUS_ACTIVE")).toBeInTheDocument();
    expect(Number(screen.getByText(/Active seconds:/).textContent.replace("Active seconds: ", ""))).toBeGreaterThan(0);
  });

  it("pauses active timing when the document is hidden and does not auto-resume", () => {
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    render(tree(<Probe />));
    fireEvent.click(screen.getByRole("button", { name: "Start stopwatch" }));
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(screen.getByText("Phase: FOCUS_PAUSED")).toBeInTheDocument();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(screen.getByText("Phase: FOCUS_PAUSED")).toBeInTheDocument();
  });
});
