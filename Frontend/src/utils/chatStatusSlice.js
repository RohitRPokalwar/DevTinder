import { createSlice } from "@reduxjs/toolkit";

// Chat extras shown on several pages:
//   unread = { total, byUser: { userId: count } }   unread messages
//   online = [userId, ...]                           connections that are online now
const chatStatusSlice = createSlice({
  name: "chatStatus",
  initialState: { unread: { total: 0, byUser: {} }, online: [] },
  reducers: {
    setUnread: (state, action) => {
      state.unread = action.payload;
    },
    setOnline: (state, action) => {
      state.online = action.payload;
    },
    // One person came online or went offline
    setPresence: (state, action) => {
      const { userId, online } = action.payload;
      const rest = state.online.filter((id) => id !== userId);
      state.online = online ? [...rest, userId] : rest;
    },
    resetChatStatus: () => ({ unread: { total: 0, byUser: {} }, online: [] }),
  },
});

export const { setUnread, setOnline, setPresence, resetChatStatus } = chatStatusSlice.actions;
export default chatStatusSlice.reducer;
