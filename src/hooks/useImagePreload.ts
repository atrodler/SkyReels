import { useEffect } from 'react';
import { Post } from '../types';
import { feedImageSrc } from '../utils/imageSize';
import { readDeviceSettings } from '../utils/deviceSettings';

/** Starts downloading the pictures of the next `preloadCount` posts, so they show without a black flash.
 *  Photos preload the same copy the post will show (`feedImageSrc`); videos their poster. */
export const useImagePreload = (posts: Post[], activeIndex: number, preloadCount: number = 5) => {
   useEffect(() => {
      if (!posts || posts.length === 0) return;
      const fit = readDeviceSettings().videoFit;
      const end = Math.min(activeIndex + 1 + preloadCount, posts.length);
      for (let i = activeIndex + 1; i < end; i++) {
         const post = posts[i];
         const url = post.videoUrl || !post.imageUrl
            ? post.imageUrl || post.thumbUrl
            : post.images && post.images.length > 1
               ? feedImageSrc(post.images[0], post.imageThumbs?.[0], post.imageRatios?.[0], fit)
               : feedImageSrc(post.imageUrl, post.thumbUrl, post.aspectRatio, fit);
         if (url) new Image().src = url;
      }
   }, [posts, activeIndex, preloadCount]);
};
