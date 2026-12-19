import axios from "axios";
import Navbar from "./NavBar";
import Footer from "./Footer";
import { Navigate, Outlet, useNavigate, useLocation } from "react-router";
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
        navigate("/login");
      }
      console.error(err);
    }
  };

  useEffect(()=>{
    fetchUser();
  },[])

  // Feed and Chat fill exactly one screen (no page scroll); the footer stays at the bottom if there is room
  const oneScreen = location.pathname === "/" || location.pathname.startsWith("/chat/");

  return (
    <div className={oneScreen ? "h-dvh overflow-hidden flex flex-col" : "min-h-screen flex flex-col"}>
      <Navbar />

      <main className={oneScreen ? "flex-1 min-h-0 overflow-y-auto flex flex-col" : "flex-1"}>
        <Outlet />
      </main>

      <Footer hideIfShort={oneScreen} />
    </div>
  );
}

export default Body;