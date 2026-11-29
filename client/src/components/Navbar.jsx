import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Navbar() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="navbar">
      <Link to="/" className="brand">EventHub</Link>
      <nav>
        <NavLink to="/" end>Events</NavLink>
        {user?.role === 'organizer' && <NavLink to="/events/new">New event</NavLink>}
        {user?.role === 'attendee' && <NavLink to="/bookings">My bookings</NavLink>}
      </nav>
      <div className="account">
        {user ? (
          <>
            <span data-testid="current-user">{user.name} · {user.role}</span>
            <button type="button" className="link" onClick={() => { signOut(); navigate('/login'); }}>Log out</button>
          </>
        ) : (
          <>
            <NavLink to="/login">Log in</NavLink>
            <NavLink to="/register">Register</NavLink>
          </>
        )}
      </div>
    </header>
  );
}
