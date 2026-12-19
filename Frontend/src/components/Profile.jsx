import Loader from "./Loader";
import EditProfile from './EditProfile'
import { useSelector } from 'react-redux'

function Profile() {
  const user=useSelector((store)=>store.user);
  return (
    user ? (<div><EditProfile user={user}/></div>) : <Loader text="Loading your profile" />
  )
}

export default Profile