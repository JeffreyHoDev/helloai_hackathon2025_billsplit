import React, { useState } from 'react';
import { getAuth, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { Link } from 'react-router-dom';
import styles from './SignUpPage.module.scss';

const SignUpPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState(''); // New state for display name
  const [error, setError] = useState(null);

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      const auth = getAuth();
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      // Update user profile with display name in Firebase Auth
      if (displayName) {
        await updateProfile(user, { displayName: displayName });
      }

      // Get ID token and send to backend to ensure Firestore data
      const idToken = await user.getIdToken(true);
      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/verify-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
      });

      const data = await response.json();
      if (response.ok) {
        console.log('User signed up successfully and data ensured in Firestore:', data);
        // TODO: Redirect to dashboard or home page after successful signup
      } else {
        setError(data.message || 'Failed to ensure user data in Firestore.');
      }
    } catch (err) {
      setError(err.message);
      console.error('Sign up error:', err);
    }
  };

  return (
    <div className={styles.container}>
      <h2 className={styles.heading}>Sign Up</h2>
      <form onSubmit={handleSignUp} className={styles.form}>
        <div className={styles.formGroup}>
          <label className={styles.label}>Email:</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={styles.input}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Password:</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className={styles.input}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Confirm Password:</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            className={styles.input}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Display Name:</label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className={styles.input}
          />
        </div>
        <button type="submit" className={styles.button}>Sign Up</button>
        {error && <p className={styles.error}>{error}</p>}
      </form>
      <p className={styles.loginText}>
        Already have an account? <Link to="/" className={styles.link}>Login</Link>
      </p>
    </div>
  );
};

export default SignUpPage;