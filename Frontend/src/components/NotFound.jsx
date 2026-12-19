// FILE: components/NotFound.jsx  (any address that does not exist)
import { Link } from "react-router";
import { useSelector } from "react-redux";

function NotFound() {
  const user = useSelector((store) => store.user);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-5 py-24 text-center">
      <p className="font-serif text-7xl text-primary">404</p>
      <h1 className="mt-4 font-serif text-2xl">That page does not <em className="text-primary">exist.</em></h1>
      <p className="mt-2 text-base-content/70">The link may be old, or the address has a typo.</p>
      <Link to={user ? "/feed" : "/"} className="btn btn-primary mt-6">{user ? "Back to the feed" : "Back to the home page"}</Link>
    </div>
  );
}

export default NotFound;
