import { createContext, useContext, useEffect, useState } from 'react';
import axios from 'axios';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('chatUser')));
  const [token, setToken] = useState(localStorage.getItem('chatToken'));

  useEffect(() => {
    if (token) {
      localStorage.setItem('chatToken', token);
      localStorage.setItem('chatUser', JSON.stringify(user));
    }
  }, [token, user]);

  const login = async (identifier, password) => {
    const res = await axios.post(`${process.env.REACT_APP_API}/auth/login`, {
      identifier, password
    });
    setToken(res.data.token);
    setUser(res.data.user);
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.clear();
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
