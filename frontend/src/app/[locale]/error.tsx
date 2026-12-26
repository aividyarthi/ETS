'use client';

import { useEffect } from 'react';
import { Button } from '@heroui/react';

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    // Log the error to an error reporting service
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col items-center gap-4 px-6 py-24 text-center">
      <h2 className="text-xl font-bold">Something went wrong!</h2>
      <Button
        color="primary"
        size="sm"
        onPress={
          // Attempt to recover by trying to re-render the segment
          () => reset()
        }
      >
        Try again
      </Button>
    </div>
  );
}
