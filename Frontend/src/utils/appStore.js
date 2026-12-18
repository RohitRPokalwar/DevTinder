 import {configureStore} from "@reduxjs/toolkit";
 import userReducer from "./userSlice"
 import feedReducer from "./feedSlice"
 import connectionReducer from "./connectionSlice"
 import requestReducer from "./requestSlice"
 import chatStatusReducer from "./chatStatusSlice"
 const appStore =configureStore({
    reducer:{
        user:userReducer,
        feed:feedReducer,
        connections:connectionReducer,
        requests:requestReducer,
        chatStatus:chatStatusReducer,
    },
 })

export default appStore;