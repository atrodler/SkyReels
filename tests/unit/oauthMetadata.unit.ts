import { describe, expect, it } from 'vitest';
import { androidSignInReturn, oauthAndroidClientMetadata, oauthClientMetadata } from '../../src/services/oauthMetadata';
import { oauthClientMetadataSchema } from '@atproto/oauth-client-browser';

describe('oauthMetadata', () => {
    it('the web and the Android app describe themselves in a way the sign-in library accepts', () => {
        expect(oauthClientMetadataSchema.parse(oauthClientMetadata('https://app.example.com')).application_type).toBe('web');
        const android = oauthClientMetadataSchema.parse(oauthAndroidClientMetadata('app.example.com'));
        expect(android).toMatchObject({ application_type: 'native', client_id: 'https://app.example.com/oauth-client-metadata-android.json' });
        // Bluesky only accepts the publishing host backwards, and one slash.
        expect(android.redirect_uris).toEqual(['com.example.app:/oauth']);
        expect(new URL(androidSignInReturn('app.example.com')).protocol).toBe('com.example.app:');
    });
});
