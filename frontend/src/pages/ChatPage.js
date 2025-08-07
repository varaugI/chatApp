import { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function ChatPage() {
  const { user, token } = useAuth();
  const socket = useSocket();
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [unread, setUnread] = useState({});

  const headers = { Authorization: `Bearer ${token}` };

  // Fetch users
  useEffect(() => {
    axios.get(`${process.env.REACT_APP_API}/users`, { headers })
      .then(res => {
        setUsers(res.data.filter(u => u._id !== user.id));
      });
  }, [user.id]);

  // Load messages when selected user changes
  useEffect(() => {
    if (!selectedUser) return;

    axios.get(`${process.env.REACT_APP_API}/messages/${selectedUser._id}`, { headers })
      .then(res => setMessages(res.data));

    setUnread(prev => ({ ...prev, [selectedUser._id]: 0 }));
  }, [selectedUser]);

  // Handle incoming messages via socket
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg) => {
      if (msg.sender === selectedUser?._id) {
        setMessages(prev => [...prev, msg]);
      } else {
        setUnread(prev => ({
          ...prev,
          [msg.sender]: (prev[msg.sender] || 0) + 1
        }));
      }
    };

    socket.on('new-message', handleNewMessage);
    return () => socket.off('new-message', handleNewMessage);
  }, [socket, selectedUser]);

  const sendMessage = async () => {
    if (!text.trim()) return;

    const msg = {
      receiverId: selectedUser._id,
      content: text
    };

    try {
      const res = await axios.post(`${process.env.REACT_APP_API}/messages`, msg, { headers });
      setMessages(prev => [...prev, res.data.message]);
      socket.emit('send-message', { to: selectedUser._id, content: text });
      setText('');
    } catch (err) {
      alert('Message failed to send');
    }
  };

  return (
    <div className="chat-container">
      {/* Sidebar */}
      <div className="user-list">
        <input
          className="search-input"
          placeholder="Search users..."
          value={search}
          onChange={(e) => setSearch(e.target.value.toLowerCase())}
        />
        {users
          .filter(u => u.username.toLowerCase().includes(search))
          .map(u => (
            <div
              className={`user-item ${selectedUser?._id === u._id ? 'active' : ''}`}
              key={u._id}
              onClick={() => setSelectedUser(u)}
            >
              <img
                src={u.profilePhoto || '/default-avatar.png'}
                alt=""
                className="avatar"
              />
              <span>{u.username}</span>
              {unread[u._id] > 0 && (
                <span className="badge">{unread[u._id]}</span>
              )}
            </div>
          ))}
      </div>

      {/* Chat area */}
      <div className="chat-area">
        {selectedUser ? (
          <>
            <div className="messages">
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`message ${msg.sender === user.id ? 'own' : 'other'}`}
                >
                  {msg.content}
                </div>
              ))}
            </div>
            <div className="input-area">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type a message..."
              />
              <button onClick={sendMessage}>Send</button>
            </div>
          </>
        ) : (
          <div className="select-user-text">Select a user to chat</div>
        )}
      </div>
    </div>
  );
}
