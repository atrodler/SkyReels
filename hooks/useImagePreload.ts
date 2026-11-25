import { useEffect } from 'react';
import { Post } from '../types';

export const useImagePreload = (posts: Post[], activeIndex: number, preloadCount: number = 5) => {
   useEffect(() => {
      if (!posts || posts.length === 0) return;

      // We preload the exact cover images/thumbnails for upcoming items
      const start = activeIndex + 1;
      const end = Math.min(activeIndex + 1 + preloadCount, posts.length);

      for (let i = start; i < end; i++) {
         const post = posts[i];
         // In SkyReels, video posters are in imageUrl or thumbUrl. Images themselves are in imageUrl.
         const urlToPreload = post.imageUrl || post.thumbUrl;

         if (urlToPreload) {
            // Instantiating an Image object tells the browser to download it if it's not already cached.
            const img = new Image();
            img.src = urlToPreload;
         }
      }
   }, [posts, activeIndex, preloadCount]);
};
