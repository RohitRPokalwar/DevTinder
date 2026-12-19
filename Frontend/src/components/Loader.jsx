// One loader for every page: a ring in the brand orange and a short line of text.
// "fill" centres it in the free space of the page; without it, it just sits where you put it.
function Loader({ text = "Loading", fill = true }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-3 px-4 py-16 ${fill ? "flex-1 min-h-[55dvh]" : ""}`}
    >
      <span className="loading loading-ring loading-lg text-primary"></span>
      <span className="eyebrow">{text}</span>
    </div>
  );
}

export default Loader;
