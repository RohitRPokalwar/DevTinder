/**
 * FILE: models/connectionRequest.model.js
 * SUMMARY: One record = one reaction between two users.
 * fromUserId = sender, toUserId = receiver, status = what happened:
 *   interested -> sender swiped right
 *   accepted   -> receiver agreed (they are now connected)
 *   rejected   -> receiver said no
 *   ignore    -> skip
 *   unmatched -> a connection that one person ended (they never see each other again)
 * A unique index stops duplicate records for the same sender->receiver pair,
 * and a pre-save check stops a user from sending a request to themselves.
 */
const mongose =require("mongoose");

const connectionRequestSchema = new mongose.Schema({
    fromUserId:{
        type: mongose.Schema.Types.ObjectId,
        ref:"UserMatchStack",
        required: true,
    },
    toUserId:{
        type: mongose.Schema.Types.ObjectId,
        ref:"UserMatchStack",
        required: true,
    },
    status:{
        type: String,
        required: true,
        enum: {
            values: ["accepted", "rejected", "interested" , "ignore", "unmatched"],
            message: `{VALUE} is not a valid status`,
        },
    },
    // Same text for A->B and B->A (the two ids sorted). Set only for real requests, never for "ignore".
    // A sparse unique index on it stops two opposite requests from both being saved at the same moment.
    pairKey:{
        type: String,
    },
},{timestamps: true}
);

//Compound Index as User A to User B can only have one connection request at a time. This will prevent duplicate requests between the same users.
connectionRequestSchema.index({ fromUserId: 1, toUserId: 1 }, { unique: true });

//Only ONE real (non-ignore) request can exist per pair, whichever direction it was sent.
//sparse = records without pairKey (ignore records) are not checked.
connectionRequestSchema.index({ pairKey: 1 }, { unique: true, sparse: true });

//Fill pairKey before every save: sorted ids for real requests, removed for "ignore"
connectionRequestSchema.pre("validate", function (next) {
    if (this.status === "ignore") {
        this.pairKey = undefined;
    } else if (this.fromUserId && this.toUserId) {
        this.pairKey = [String(this.fromUserId), String(this.toUserId)].sort().join("-");
    }
    next();
});

//Requests and connections look up by toUserId and status
connectionRequestSchema.index({toUserId:1 , status:1});

//Error Handling for the connectionRequestSchema. If the fromUserId and toUserId are same then we should not allow the user to send the request.    
connectionRequestSchema.pre("save", async function (next) {
    if (this.fromUserId.equals(this.toUserId)) {
        return next(new Error("You cannot send a connection request to yourself."));
    }
    next();
});

module.exports = mongose.model("ConnectionRequest", connectionRequestSchema);
