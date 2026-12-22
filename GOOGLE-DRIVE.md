# ReMind video setup

1. Create a dedicated Google Cloud service account and enable the Google Drive API. It needs no project roles. Create a JSON key and keep it private.
2. Ask the owner to share a dedicated restricted folder with the service account email as Viewer. Allow viewers to download files, since ReMind reads the MP4 for its own player. Only include videos authorised for participants.
3. Inside that folder create Week 1 through Week 6. In each, upload Video 1.mp4 and Video 2.mp4 using those exact names. Use H.264 video with AAC audio and web fast start. Avoid shortcuts and duplicates.
4. In Vercel production settings, set REMIND_DRIVE_FOLDER_ID to the folder ID after /folders/ and before any question mark. Set REMIND_DRIVE_CREDENTIALS as a sensitive variable containing the entire JSON key file. Never commit or send that file. Redeploy once.
5. In Manage activities, check availability and set release dates. Existing explicit schedules apply immediately. Unscheduled Drive videos start locked. Folder changes appear on a fresh request after the one-minute cache expires. Refresh the page after uploading.
6. Test with a participant account. Check seeking, completion, the affirmation and replay. Drive download quotas and Vercel streaming limits apply.

Both variables switch video delivery from the original preview to Drive. Remove both and redeploy to revert. Participant accounts and scores remain in Supabase.
