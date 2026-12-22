"use client";

import { useState } from "react";

export default function Counter() {
  const [count, setCount] = useState(0);

  return (
    <div>
      <h2>Enquiry Counter</h2>

      <p>Current count: {count}</p>

      <button onClick={() => setCount(count + 1)}>Add one</button>
    </div>
  );
}
