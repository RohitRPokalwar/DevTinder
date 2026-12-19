import axios from "axios";
import Navbar from "./NavBar";
import Footer from "./Footer";
import { Outlet, useNavigate, useLocation } from "react-router";
import { useDispatch, useSelector } from "react-redux";
import {addUser} from "../utils/userSlice"
import { useEffect } from "react";

const PUBLIC_ROUTES = ["/login", "/forgot-password"];
const isPublicRoute = (pathname) =>
  PUBLIC_ROUTES.includes(pathname) || pathname.startsWith("/reset-password/") || pathname.startsWith("/verify-email/");

function Body() {
  const dispatch=useDispatch();
  const navigate=useNavigate();
  const location=useLocation();
  const userData=useSelector((store)=>store.user);

  const fetchUser =async () =>{
    if(userData) return;
    if(isPublicRoute(location.pathname)) return;
   try{
     const res = await axios.get("/api/profile/view",
     { 
      withCredentials:true,
     });
     dispatch(addUser(res.data));

    }catch(err){
      if(err.status==401){
        // the public home page ("/") is allowed to be seen without logging in
        if (location.pathname !== "/") navigate("/login");
      }
      console.error(err);
    }
  };

  useEffect(()=>{
    fetchUser();
  },[])

  // A proper tab title for each page
  useEffect(()=>{
    const titles = { "/": "MatchStack - find the developer you will ship with", "/login": "Log in", "/feed": "Feed", "/profile": "Edit profile", "/connections": "Connections", "/requests": "Requests", "/premium": "Premium", "/settings": "Settings", "/admin": "Admin", "/forgot-password": "Forgot password" };
    const p = location.pathname;
    const t = titles[p] || (p.startsWith("/chat/") ? "Chat" : p.startsWith("/user/") ? "Profile" : p.startsWith("/reset-password/") ? "Reset password" : p.startsWith("/verify-email/") ? "Verify email" : "Page not found");
    document.title = p === "/" ? t : t + " | MatchStack";
  },[location.pathname])

  // Feed and Chat fill exactly one screen (no page scroll); the footer stays at the bottom if there is room
  const oneScreen = location.pathname === "/feed" || location.pathname.startsWith("/chat/");

  // Sign-in style pages: one small card, centred in the space between header and footer
  const centred = ["/login", "/forgot-password"].includes(location.pathname) || location.pathname.startsWith("/reset-password/") || location.pathname.startsWith("/verify-email/");

  return (
    <div className={oneScreen ? "h-dvh overflow-hidden flex flex-col" : "min-h-dvh flex flex-col"}>
      <Navbar />

      <main className={oneScreen ? "flex-1 min-h-0 overflow-y-auto flex flex-col" : centred ? "flex-1 flex flex-col" : "flex-1"}>
        <Outlet />
      </main>

      <Footer hideIfShort={oneScreen} />
    </div>
  );
}

export default Body;