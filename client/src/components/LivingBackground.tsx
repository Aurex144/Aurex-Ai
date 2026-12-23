import React from 'react';

export const LivingBackground: React.FC = () => {
  return (
    <div aria-hidden="true" className="living-bg">
      <div className="living-blob living-blob-primary" />
      <div className="living-blob living-blob-amber" />
      <div className="living-blob living-blob-teal" />
    </div>
  );
};
