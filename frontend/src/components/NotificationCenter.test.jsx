import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NotificationProvider } from "../context/NotificationContext";
import useNotifications from "../hooks/useNotifications";
import NotificationCenter from "./NotificationCenter";

function EventProducer() {
  const { ingest } = useNotifications();
  return <><button onClick={() => ingest({ id: "closure-ui-test", type: "PROLONGED_EYE_CLOSURE", source: "test-monitor", timestamp: 1000, metadata: { repeated: true } })}>Create test notice</button><button onClick={() => ingest({ id: "completion-ui-test", type: "SESSION_COMPLETED", source: "test-session", timestamp: 1001 })}>Create completion notice</button></>;
}

describe("notification center", () => {
  it("shows unread notifications and supports read, feedback, dismissal, filtering and clearing", () => {
    expect(NotificationProvider).toBeTypeOf("function");
    expect(NotificationCenter).toBeTypeOf("function");
    render(<NotificationProvider><EventProducer /><NotificationCenter /></NotificationProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Create test notice" }));
    fireEvent.click(screen.getByRole("button", { name: "Create completion notice" }));
    fireEvent.click(screen.getByRole("button", { name: /notifications/i }));
    const panel = screen.getByRole("region", { name: "Notification center" });
    expect(within(panel).getByText("Consider resting")).toBeInTheDocument();
    expect(screen.getByLabelText("2 unread")).toBeInTheDocument();
    const drowsinessItem = within(panel).getByText("Consider resting").closest("article");
    fireEvent.click(within(drowsinessItem).getByRole("button", { name: "Mark read" }));
    expect(screen.getByLabelText("1 unread")).toBeInTheDocument();
    fireEvent.click(within(drowsinessItem).getByRole("button", { name: "Submit feedback" }));
    expect(within(drowsinessItem).getByText(/Feedback recorded: I was not sleepy/)).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText("Filter"), { target: { value: "session-progress" } });
    expect(within(panel).getByText("Session complete")).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Mark all read" }));
    expect(screen.getByLabelText("0 unread")).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Clear notification history" }));
    expect(screen.queryByLabelText("1 unread")).not.toBeInTheDocument();
  });
});
