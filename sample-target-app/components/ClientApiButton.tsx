'use client';

import { useState } from 'react';

export default function ClientApiButton() {
  const [status, setStatus] = useState('idle');

  const onClick = async () => {
    setStatus('loading');
    const res = await fetch('/api/products?source=client', { cache: 'no-store' });
    setStatus(`done (${res.status})`);
  };

  return (
    <button onClick={onClick} style={{ padding: '10px 14px', fontSize: 16 }}>
      Client API Call ({status})
    </button>
  );
}
