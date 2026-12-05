import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

/** First page for visitors: just TIMU and a way in. */
export default function Landing() {
  return (
    <div className="landing-min">
      <motion.div className="landing-min-inner" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}>
        <h1 className="landing-word"><span className="grad-text">TIMU</span></h1>
        <p className="landing-sub">Today I Messed Up</p>
        <Link to="/timus" className="btn btn-primary btn-lg landing-go">Let’s explore</Link>
        <p className="landing-links"><Link to="/login">Log in</Link><span>·</span><Link to="/signup">Sign up</Link></p>
      </motion.div>
    </div>
  );
}
