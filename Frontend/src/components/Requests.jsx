import Loader from "./Loader";
import axios from 'axios';
import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux';
import { addRequests, removeRequests } from '../utils/requestSlice';
import { Link } from 'react-router-dom';

function Requests() {
    const dispatch = useDispatch();
    const requests = useSelector((store) => store.requests);
    const [sent, setSent] = useState([]);
    const [loaded, setLoaded] = useState(false);       // the received list has been asked for on this visit
    const [sentLoaded, setSentLoaded] = useState(false);
    const [busy, setBusy] = useState("");               // which button is waiting for the server (id + action)
    const isBusy = (id) => busy.startsWith(id);

    const getRequests = async () => {
        try {
            const res = await axios.get("/api/user/connections/recived", {
                withCredentials: true,
            })
            dispatch(addRequests(res.data));
        } catch {
            dispatch(addRequests([]));
        }
    }

    const reviewRequest = async (status, requestId) => {
        setBusy(requestId + status);
        try { await reviewRequestNow(status, requestId); } finally { setBusy(""); }
    };

    const reviewRequestNow = async (status, requestId) => {
        try {
            await axios.post(`/api/request/review/${status}/${requestId}`, {}, {
                withCredentials: true,
            });
            dispatch(removeRequests(requestId));
        } catch (err) {
            console.error(err);
        }
    };

    // Requests I sent that nobody answered yet
    const getSent = async () => {
        try {
            const res = await axios.get("/api/user/connections/sent");
            setSent(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    const cancelRequest = async (requestId) => {
        setBusy(requestId + "cancel");
        try { await cancelRequestNow(requestId); } finally { setBusy(""); }
    };

    const cancelRequestNow = async (requestId) => {
        try {
            await axios.delete(`/api/request/cancel/${requestId}`);
            setSent((prev) => prev.filter((r) => r._id !== requestId));
        } catch (err) {
            console.error(err);
        }
    };

    useEffect(() => {
        // The second call runs after the first one finishes
        getRequests().finally(() => { setLoaded(true); getSent().finally(() => setSentLoaded(true)); });
    }, [])

    if (!requests || !loaded) return <Loader text="Loading requests" />;

    const sentLoading = !sentLoaded && <Loader text="Loading requests you sent" fill={false} />;

    // The "waiting for an answer" list (shown under the received requests, or alone)
    const sentSection = sent.length > 0 && (
        <div className="flex flex-col items-center gap-3 w-full border-t border-base-300 pt-8 mt-4">
            <h2 className="text-xl font-bold">Requests you sent</h2>
            {sent.map((row) => (
                <div key={row._id} className="flex items-center gap-3 bg-base-200 rounded-lg px-4 py-2 w-full max-w-3xl">
                    <div className="avatar">
                        <div className="w-10 rounded-full"><img alt="Profile" src={row.toUserId.photoUrl} /></div>
                    </div>
                    <Link to={`/user/${row.toUserId._id}`} className="flex-1 hover:underline">
                        {row.toUserId.firstName} {row.toUserId.lastName}
                    </Link>
                    <button className="btn btn-outline btn-sm" disabled={isBusy(row._id)} onClick={() => cancelRequest(row._id)}>{busy === row._id + "cancel" ? <span className="loading loading-spinner loading-sm"></span> : "Cancel"}</button>
                </div>
            ))}
        </div>
    );

    if (requests.length === 0) {
        return (
            <div className="flex flex-col items-center my-10 gap-4 px-4">
                <h1 className="font-serif text-3xl">No requests right now</h1>
                {sentLoading}{sentSection}
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center my-10 gap-6 px-4">
            <h1 className="font-serif text-3xl sm:text-4xl"><span className="eyebrow mb-1 block">(01) Inbox</span><em className="text-primary">Requests</em></h1>
            {requests.map((request) => {
                const sender = request.fromUserId;
                return (
                    <div key={request._id} className="card bg-base-200 w-full max-w-3xl md:card-side shadow-xl">
                        <figure className="md:w-2/5 md:shrink-0">
                            <img
                                src={sender.photoUrl}
                                alt="Profile"
                                className="h-60 w-full object-cover md:h-full"
                            />
                        </figure>
                        <div className="card-body">
                            <h2 className="card-title text-2xl">{sender.firstName} {sender.lastName}</h2>
                            <p>{sender.about}</p>
                            <div className="mt-2">
                                <h3 className="font-bold">Skills</h3>
                                <div className="flex flex-wrap gap-2 mt-2">
                                    {sender.skills && sender.skills.map((skill, index) => (
                                        <div key={index} className="badge badge-primary">{skill}</div>
                                    ))}
                                </div>
                            </div>
                            <div className="card-actions justify-between mt-6">
                                <button className="btn btn-error" disabled={isBusy(request._id)} onClick={() => reviewRequest("rejected", request._id)}>{busy === request._id + "rejected" ? <span className="loading loading-spinner loading-sm"></span> : "Reject"}</button>
                                <Link to={`/user/${sender._id}`}>
                                    <button className="btn btn-outline">View Profile</button>
                                </Link>
                                <button className="btn btn-success" disabled={isBusy(request._id)} onClick={() => reviewRequest("accepted", request._id)}>{busy === request._id + "accepted" ? <span className="loading loading-spinner loading-sm"></span> : "Accept"}</button>
                            </div>
                        </div>
                    </div>
                );
            })}
            {sentLoading}{sentSection}
        </div>
    )
}

export default Requests