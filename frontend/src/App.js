import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, useNavigate } from 'react-router-dom';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import LoginPage from './components/LoginPage';
import SignUpPage from './components/SignUpPage';
import DashboardPage from './components/DashboardPage';
import UploadReceiptPage from './components/UploadReceiptPage'; // Import UploadReceiptPage
import ReceiptDetailPage from './components/ReceiptDetailPage'; // Import ReceiptDetailPage
import ProfilePage from './components/ProfilePage';

import './App.module.scss'; // Import the global SCSS file

import Layout from './components/Layout';

// A simple ProtectedRoute component
const ProtectedRoute = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const navigate = useNavigate();
  const auth = getAuth();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setIsAuthenticated(true);
      } else {
        setIsAuthenticated(false);
        navigate('/'); // Redirect to login if not authenticated
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [auth, navigate]);

  if (loading) {
    return <div>Loading authentication...</div>; // Or a loading spinner
  }

  return isAuthenticated ? <Layout>{children}</Layout> : null; // Render children only if authenticated
};

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/upload"
            element={
              <ProtectedRoute>
                <UploadReceiptPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/receipts/:receiptId"
            element={
              <ProtectedRoute>
                <ReceiptDetailPage />
              </ProtectedRoute>
            }
          />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;