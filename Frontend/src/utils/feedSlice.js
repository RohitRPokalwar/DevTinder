import { createSlice } from "@reduxjs/toolkit";

const feedSlice=createSlice({
    name:'feed',
    initialState:null,
    reducers: {
        addFeed:(state , action)=>{
            return action.payload;
        },
        removeFeed:(state , action)=>{
            return state.slice(1);
        },
        // Undo: put the person back on top of the pile
        restoreFeed:(state , action)=>{
            return [action.payload, ...(state || [])];
        },
    },
});


export const {addFeed , removeFeed , restoreFeed}=feedSlice.actions;
export default feedSlice.reducer;