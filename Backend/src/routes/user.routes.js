/**
 * FILE: routes/user.routes.js
 * SUMMARY: Read-only routes for the main screens (all start with /api, login needed):
 *   GET /user/feed                 swipe cards, best match first (shared skills +10, premium +5)
 *   GET /user/Allconnections       people I am connected with (accepted)
 *   GET /user/connections/recived  requests sent TO me that are waiting
 *   GET /user/mutual-connections   "People You May Know": friends of my friends (2 steps out)
 * The feed hides people I already reacted to (ignore only hides for the one who ignored).
 */
const express=require('express')
const userRouter=express.Router();

const {userAuth} = require("../middlewares/auth.middleware");
const connectionRequest = require("../models/connectionRequest.model");
const UserMatchStack = require("../models/user.model");
const PriorityQueue = require("../utils/PriorityQueue");
const { getBlockedIds } = require("../utils/blockHelpers");
const { isPremiumNow } = require("../utils/swipeLimit");

// Only these fields of another person are ever sent to the browser
const PUBLIC_FIELDS = "firstName lastName photoUrl about skills isPremium age gender";

// Makes user text safe to put inside a regular expression (so "C++" is not a pattern)
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Mutual Connections / friends of friends (graph traversal, 2 levels)
userRouter.get("/user/mutual-connections", userAuth, async (req, res) => {
    try {
        const loggedInUserId = req.user._id.toString();

        // 1. Get all accepted connections of the logged-in user, populating name info
        const directConnections = await connectionRequest.find({
            $or: [
                { toUserId: loggedInUserId, status: "accepted" },  
                { fromUserId: loggedInUserId, status: "accepted" }
            ]
        }).populate("fromUserId", "firstName lastName")
          .populate("toUserId", "firstName lastName");

        // Full name without "undefined" when lastName is empty
        const fullName = (u) => [u.firstName, u.lastName].filter(Boolean).join(" ");

        const myConnections = new Map(); // userId -> Name
        directConnections.forEach(conn => {
            const from = conn.fromUserId;
            const to = conn.toUserId;
            if (!from || !to) return; // a deleted user, skip
            if (from._id.toString() === loggedInUserId) {
                myConnections.set(to._id.toString(), fullName(to));
            } else {
                myConnections.set(from._id.toString(), fullName(from));
            }
        });

        // 2. Look one more level out: friends of my friends (2nd degree)
        const visited = new Set(myConnections.keys());
        visited.add(loggedInUserId); // Don't recommend ourselves

        // Skip anyone blocked in either direction
        (await getBlockedIds(loggedInUserId)).forEach((id) => visited.add(id));

        // Also skip people I already sent a request to, or who sent me one
        // (ignored people are allowed, you may still connect with them)
        const existingRecords = await connectionRequest.find({
            status: { $ne: "ignore" },
            $or: [{ fromUserId: loggedInUserId }, { toUserId: loggedInUserId }]
        }).select("fromUserId toUserId");
        existingRecords.forEach(r => {
            visited.add(r.fromUserId.toString());
            visited.add(r.toUserId.toString());
        });

        // Assuming we want up to 2nd degree connections (friends of friends)
        const secondDegreeConnections = await connectionRequest.find({
            $and: [
                { status: "accepted" },
                {
                    $or: [
                        { toUserId: { $in: Array.from(myConnections.keys()) } },
                        { fromUserId: { $in: Array.from(myConnections.keys()) } }
                    ]
                }
            ]
        });

        const mutualFriendsMap = new Map(); // suggestedUserId -> Set of mutual friend names

        secondDegreeConnections.forEach(conn => {
            const from = conn.fromUserId.toString();
            const to = conn.toUserId.toString();

            if (myConnections.has(from) && !visited.has(to)) {
                if (!mutualFriendsMap.has(to)) {
                    mutualFriendsMap.set(to, new Set());
                }
                mutualFriendsMap.get(to).add(myConnections.get(from));
            } else if (myConnections.has(to) && !visited.has(from)) {
                if (!mutualFriendsMap.has(from)) {
                    mutualFriendsMap.set(from, new Set());
                }
                mutualFriendsMap.get(from).add(myConnections.get(to));
            }
        });

        const suggestedUserIds = Array.from(mutualFriendsMap.keys());

        const suggestedUsers = await UserMatchStack.find({
            _id: { $in: suggestedUserIds }
        }).select(PUBLIC_FIELDS);

        const responseData = suggestedUsers.map(user => {
            const userObj = user.toObject();
            userObj.mutualConnections = Array.from(mutualFriendsMap.get(user._id.toString()) || []);
            return userObj;
        });

        res.send(responseData);

    } catch (err) {
        console.error("mutual-connections error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});

//Check the all Connections
userRouter.get("/user/Allconnections" , userAuth , async (req , res)=>{
    try{
    const userID=req.user._id;
    const connectionAll = await connectionRequest.find({
           $or:[
            {toUserId:userID , status:"accepted"},
            {fromUserId:userID , status:"accepted"}
           ],
        })        .populate("fromUserId" , PUBLIC_FIELDS)
            .populate("toUserId" , PUBLIC_FIELDS);

    const blocked = await getBlockedIds(userID);
    const data=connectionAll
      .filter((row)=> row.fromUserId && row.toUserId) // skip deleted users
      .filter((row)=> !blocked.has(String(row.fromUserId._id)) && !blocked.has(String(row.toUserId._id)))
      .map((row)=>{
        if(row.fromUserId._id.toString()===userID.toString()){
           return row.toUserId;
        }
        return row.fromUserId;
    });
        res.send(data);
    }catch(err){
        console.error("Allconnections error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});


//View or Check all Connections Recived
userRouter.get("/user/connections/recived" , userAuth , async (req , res)=>{
    try{
    const userID=req.user._id;
    const connectionAll = await connectionRequest.find({
            toUserId:userID,
            status:"interested"
        }).populate("fromUserId" , PUBLIC_FIELDS);
        const blocked = await getBlockedIds(userID);
        res.send(connectionAll.filter((row) => row.fromUserId && !blocked.has(String(row.fromUserId._id))));
    }catch(err){
        console.error("connections/recived error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});

// Requests I sent that are still waiting (so I can cancel them)
userRouter.get("/user/connections/sent" , userAuth , async (req , res)=>{
    try{
        const userID=req.user._id;
        const sent = await connectionRequest.find({
            fromUserId:userID,
            status:"interested"
        }).sort({createdAt:-1}).populate("toUserId" , PUBLIC_FIELDS);
        const blocked = await getBlockedIds(userID);
        res.send(sent.filter((row) => row.toUserId && !blocked.has(String(row.toUserId._id))));
    }catch(err){
        console.error("connections/sent error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});

userRouter.get("/user/feed" , userAuth , async (req , res)=>{
    try{

        const loggedInUser=req.user;
        const page=Math.max(parseInt(req.query.page)||1, 1);
        const limit=Math.min(Math.max(parseInt(req.query.limit)||10, 1), 50);


        const skip=(page-1)*limit;

        // ---- Optional filters: ?skills=React,Node.js&minAge=20&maxAge=30 ----
        const filters = [];
        if (req.query.skills !== undefined) {
            // The skills filter is a Premium feature (the age filter stays free)
            if (!isPremiumNow(loggedInUser)) {
                return res.status(403).send("ERROR: The skills filter is a Premium feature");
            }
            const wanted = String(req.query.skills).split(",").map(s => s.trim()).filter(Boolean).slice(0, 5);
            if (wanted.some(s => s.length > 40)) {
                return res.status(400).send("ERROR: Each skill must be 40 characters or less");
            }
            if (wanted.length) {
                // Any one of the skills, ignoring capital letters
                filters.push({ skills: { $in: wanted.map(s => new RegExp("^" + escapeRegex(s) + "$", "i")) } });
            }
        }
        const readAge = (value) => (value === undefined || value === "" ? null : Number(value));
        const minAge = readAge(req.query.minAge);
        const maxAge = readAge(req.query.maxAge);
        for (const age of [minAge, maxAge]) {
            if (age !== null && (!Number.isInteger(age) || age < 18 || age > 100)) {
                return res.status(400).send("ERROR: Age must be a whole number from 18 to 100");
            }
        }
        if (minAge !== null && maxAge !== null && minAge > maxAge) {
            return res.status(400).send("ERROR: Minimum age cannot be above maximum age");
        }
        if (minAge !== null || maxAge !== null) {
            // People who never set an age are left out when an age filter is on
            filters.push({ age: { ...(minAge !== null && { $gte: minAge }), ...(maxAge !== null && { $lte: maxAge }) } });
        }

        //find all Connections (sent+recived)
        const ConnectionRequests=await connectionRequest.find({
            $or:[
                {fromUserId:loggedInUser._id},
                // Someone who ignored ME must not disappear from MY feed
                {toUserId:loggedInUser._id, status:{$ne:"ignore"}}
            ]
        }).select("fromUserId  toUserId");

        // Blocked people (either way) never show up
        const hideUsers=await getBlockedIds(loggedInUser._id);

        ConnectionRequests.forEach(conn => {
            hideUsers.add(conn.fromUserId.toString());
            hideUsers.add(conn.toUserId.toString());
        });

        const users=await UserMatchStack.find({
            $and:[
                {_id : {$nin:Array.from(hideUsers)}},
                {_id : {$ne:loggedInUser._id}},
                ...filters,
            ],
        }).select(PUBLIC_FIELDS);

        // My skills as a Set, built ONCE (not again for every candidate user)
        const mySkills = new Set((loggedInUser.skills || []).map(s => s.toLowerCase()));

        // Scoring algorithm: 10 points for every matching skill
        const calculateScore = (candidate) => {
            let score = 0;
            // Set removes repeats, so listing "React" twice cannot score twice
            new Set((candidate.skills || []).map(s => s.toLowerCase())).forEach(skill => {
                if(mySkills.has(skill)) score += 10; // High weight for matching skill
            });
            if (candidate.isPremium) score += 5; // Slight boost for premium users

            return score;
        };

        // Priority Queue (Max-Heap) based on compatibility score.
        // Equal scores: the newer account (bigger id) comes first, so the order is always the same.
        const scored = users.map(user => ({ user, score: calculateScore(user) }));
        const pq = PriorityQueue.fromArray(scored, (a, b) =>
            a.score > b.score ||
            (a.score === b.score && String(a.user._id) > String(b.user._id))
        );

        // Take out only as many as this page needs (skip + limit), best first
        const sortedUsers = [];
        while(!pq.isEmpty() && sortedUsers.length < skip + limit) {
            sortedUsers.push(pq.dequeue().user);
        }

        // Cut out the current page
        const paginatedUsers = sortedUsers.slice(skip, skip + limit);

        res.send(paginatedUsers);
    }catch(err){
        console.error("feed error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});
module.exports=userRouter;

