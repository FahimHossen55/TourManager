"use client";
export default function ErrorPanel({ reset }: { reset: () => void }) {
  return (
    <section className="panel">
      <h2>Could not load the workspace</h2>
      <p>Check your connection and try again.</p>
      <button className="text-btn" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
