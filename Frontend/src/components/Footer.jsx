// hideIfShort: on one-screen pages (Feed, Chat) the footer is dropped when the screen is too short for it
function Footer({ hideIfShort = false }) {
  return (
    <footer className={`footer footer-center bg-base-300 text-base-content p-2 text-sm shrink-0 ${hideIfShort ? "[@media(max-height:699px)]:hidden" : ""}`}>
      <aside>
        <p>
          © {new Date().getFullYear()} MatchStack. All rights reserved.
        </p>
      </aside>
    </footer>
  );
}

export default Footer;