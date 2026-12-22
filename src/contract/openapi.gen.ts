// 此檔由 scripts/contract.ts 依 src/contract/openapi.json 產生，禁止手改；更新請執行 pnpm contract:sync 或 pnpm contract:gen。

export interface paths {
    "/activity/recent": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["partyRecentActivity"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/announcements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationListAdminAnnouncements"];
        put?: never;
        post: operations["moderationCreateAnnouncement"];
        delete: operations["moderationClearAnnouncements"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/announcements/primary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationGetPrimaryAnnouncement"];
        put: operations["moderationPutPrimary"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/announcements/{announcementId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["moderationDeleteAnnouncement"];
        options?: never;
        head?: never;
        patch: operations["moderationUpdateAnnouncement"];
        trace?: never;
    };
    "/admin/bans": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationListBans"];
        put?: never;
        post: operations["moderationBan"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/bans/{banId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["moderationUnban"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/bug-reports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationListAdminBugReports"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/bug-reports/{reportId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationGetAdminBugReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["moderationUpdateBugReport"];
        trace?: never;
    };
    "/admin/guilds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationListAdminGuilds"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/guilds/{guildId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["moderationForceDisband"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/notice": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationGetAdminNotice"];
        put: operations["moderationReplaceNotice"];
        post?: never;
        delete: operations["moderationClearNotice"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/parties": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationListAdminParties"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/parties/{partyId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["moderationForceClose"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationGetAdminStats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/announcements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationListAnnouncements"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/announcements/latest": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationGetLatestAnnouncement"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/discord/authorize": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["identityDiscordAuthorize"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/discord/callback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["identityDiscordCallback"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/discord/upgrade": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["identityDiscordUpgrade"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["identityLogout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/quick-login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["identityQuickLogin"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/quick-login/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["identityQuickLoginStatus"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bug-reports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationListBugReports"];
        put?: never;
        post: operations["moderationSubmitBugReport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/catalog/job-classes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["catalogListJobClasses"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/catalog/maps": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["catalogListMaps"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/catalog/raid-targets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["catalogListRaidTargets"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/characters/{characterId}/avatar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["identityCharacterAvatar"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/dev/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["identityCreateDevSession"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guest-sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["identityCreateGuest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildListGuilds"];
        put?: never;
        post: operations["guildCreateGuild"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildGetGuild"];
        put?: never;
        post?: never;
        delete: operations["guildDisbandGuild"];
        options?: never;
        head?: never;
        patch: operations["guildUpdateGuild"];
        trace?: never;
    };
    "/guilds/{guildId}/announcements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildListAnnouncements"];
        put?: never;
        post: operations["guildCreateAnnouncement"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/announcements/{announcementId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["guildDeleteAnnouncement"];
        options?: never;
        head?: never;
        patch: operations["guildUpdateAnnouncement"];
        trace?: never;
    };
    "/guilds/{guildId}/boss-configs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildListBossConfigs"];
        put: operations["guildReplaceBossConfigs"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/icon": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildGetGuildIcon"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/join-requests": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildListJoinRequests"];
        put?: never;
        post: operations["guildJoinGuild"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/join-requests/{requestId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["guildReviewJoinRequest"];
        trace?: never;
    };
    "/guilds/{guildId}/leadership-transfers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["guildTransferLeadership"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/match-candidates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildListMatchCandidates"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/match-runs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildListMatchRuns"];
        put?: never;
        post: operations["guildRunMatch"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/match-runs/current-draft": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildGetCurrentDraft"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/match-runs/{runId}/generation": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["guildGenerateRun"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/me/calendar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildGetCalendar"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/me/preferences": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildGetMyPreferences"];
        put: operations["guildReplaceMyPreferences"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildListGuildMembers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/members/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["guildLeaveGuild"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/guilds/{guildId}/members/{accountId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["guildKickGuildMember"];
        options?: never;
        head?: never;
        patch: operations["guildChangeGuildRole"];
        trace?: never;
    };
    "/guilds/{guildId}/messages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["messagingListGuildMessages"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lobby/messages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["messagingListLobbyMessages"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["identityGetMe"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/applications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["partyListMyApplications"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/characters": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["identityListCharacters"];
        put?: never;
        post: operations["identityCreateCharacter"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/characters/{characterId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["identityDeleteCharacter"];
        options?: never;
        head?: never;
        patch: operations["identityUpdateCharacter"];
        trace?: never;
    };
    "/me/direct-rooms": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["messagingListDirect"];
        put?: never;
        post: operations["messagingOpenDirect"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/direct-rooms/{roomId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["messagingLeaveDirect"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/direct-rooms/{roomId}/messages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["messagingDirectHistory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/direct-rooms/{roomId}/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["messagingMarkDirectRead"];
        trace?: never;
    };
    "/me/guilds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["guildListMyGuilds"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/identities/discord": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["identityLinkDiscord"];
        delete: operations["identityUnlinkDiscord"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/notifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["messagingListNotifications"];
        put?: never;
        post?: never;
        delete: operations["messagingDeleteReadNotifications"];
        options?: never;
        head?: never;
        patch: operations["messagingMarkAllNotificationsRead"];
        trace?: never;
    };
    "/me/notifications/unread-count": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["messagingCountUnreadNotifications"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/notifications/{notificationId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["messagingDeleteNotification"];
        options?: never;
        head?: never;
        patch: operations["messagingMarkNotificationRead"];
        trace?: never;
    };
    "/me/party-history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["partyPartyHistory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/pin": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["identityUpdatePIN"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["identitySwitchSessionCharacter"];
        trace?: never;
    };
    "/notice": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["moderationGetNotice"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["partyListParties"];
        put?: never;
        post: operations["partyCreateParty"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/quick-join": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["partyQuickJoin"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/{partyId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["partyGetParty"];
        put: operations["partyReplaceParty"];
        post?: never;
        delete: operations["partyCloseParty"];
        options?: never;
        head?: never;
        patch: operations["partyUpdateParty"];
        trace?: never;
    };
    "/parties/{partyId}/applications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["partyListApplications"];
        put?: never;
        post: operations["partyApply"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/{partyId}/applications/{applicationId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["partyCancelApplication"];
        options?: never;
        head?: never;
        patch: operations["partyReviewApplication"];
        trace?: never;
    };
    "/parties/{partyId}/liveness": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["partyConfirmLiveness"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/{partyId}/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["partyJoinParty"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/{partyId}/members/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["partyLeaveParty"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/{partyId}/members/{memberId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["partyKickMember"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/{partyId}/messages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["messagingListPartyMessages"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/{partyId}/password-checks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["partyVerifyPassword"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/{partyId}/slots": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["partyAddSlot"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/parties/{partyId}/slots/{slotId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["partyDeleteSlot"];
        options?: never;
        head?: never;
        patch: operations["partyUpdateSlot"];
        trace?: never;
    };
    "/parties/{partyId}/visitors/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["partyEnterQuickParty"];
        post?: never;
        delete: operations["partyLeaveVisit"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stats/online": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["statsGetOnline"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stats/online-characters": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["statsOnlineCharacters"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stats/summary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["statsSummary"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        CatalogJobClassItem: {
            /** Format: int32 */
            id: number;
            name: string;
        };
        CatalogMapItem: {
            code: string;
            /** Format: int32 */
            id: number;
            name: string;
            region: string;
        };
        CatalogRaidTargetItem: {
            /** Format: uuid */
            id: string;
            kind: components["schemas"]["CatalogRaidTargetKind"];
            name: string;
            /** Format: int32 */
            sort_order: number;
        };
        /** @enum {string} */
        CatalogRaidTargetKind: "BOSS" | "GROUP";
        CharacterUpdatedEvent: {
            data: components["schemas"]["EventsCharacterUpdated"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "character.updated";
        };
        ChatMessageCreatedEvent: {
            data: components["schemas"]["EventsChatMessageCreated"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "chat.message_created";
        };
        DirectRoomChangedEvent: {
            data: components["schemas"]["EventsDirectRoomChanged"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "direct.room_changed";
        };
        /** @enum {string} */
        ErrorCode: "ACCESS_ADMIN_REQUIRED" | "ACCESS_FORBIDDEN" | "ACCESS_MEMBER_REQUIRED" | "ACCESS_ORIGIN_REJECTED" | "ACCESS_SESSION_REQUIRED" | "CATALOG_RAID_TARGET_KIND_INVALID" | "CATALOG_SEED_INVALID" | "GUILD_ALREADY_MEMBER" | "GUILD_ANNOUNCEMENT_NOT_FOUND" | "GUILD_CAPACITY_TOO_SMALL" | "GUILD_FORBIDDEN" | "GUILD_FULL" | "GUILD_INVALID" | "GUILD_JOIN_MODE_INVALID" | "GUILD_JOIN_REQUEST_NOT_FOUND" | "GUILD_JOIN_SETTINGS_CHANGED" | "GUILD_MATCH_INELIGIBLE" | "GUILD_MATCH_RUN_CHANGED" | "GUILD_MATCH_RUN_NOT_FOUND" | "GUILD_MEMBER_NOT_FOUND" | "GUILD_NOT_FOUND" | "GUILD_PASSWORD_INCORRECT" | "GUILD_PASSWORD_REQUIRED" | "IDEMPOTENCY_KEY_INVALID" | "IDEMPOTENCY_KEY_MISMATCH" | "IDENTITY_ACCOUNT_BANNED" | "IDENTITY_ACCOUNT_NAME_INVALID" | "IDENTITY_ACCOUNT_NAME_TAKEN" | "IDENTITY_ALREADY_AUTHENTICATED" | "IDENTITY_BAN_ADMIN_PROTECTED" | "IDENTITY_BAN_CONFLICT" | "IDENTITY_BAN_INVALID" | "IDENTITY_BAN_NOT_FOUND" | "IDENTITY_CHARACTER_NOT_FOUND" | "IDENTITY_CHARACTER_UNAVAILABLE" | "IDENTITY_CURRENT_CHARACTER_REQUIRED" | "IDENTITY_DISCORD_ALREADY_LINKED" | "IDENTITY_DISCORD_TAKEN" | "IDENTITY_DISCORD_UNAVAILABLE" | "IDENTITY_INVALID_CREDENTIALS" | "IDENTITY_LAST_LOGIN_METHOD" | "IDENTITY_OAUTH_FAILED" | "IDENTITY_OAUTH_INTENT_INVALID" | "IDENTITY_OAUTH_STATE_INVALID" | "IDENTITY_PIN_INVALID" | "IDENTITY_PLAYER_CODE_INVALID" | "IDENTITY_PLAYER_CODE_TAKEN" | "IDENTITY_PRIMARY_CHARACTER_PROTECTED" | "IDENTITY_PROFILE_INVALID" | "IDENTITY_TOO_MANY_ATTEMPTS" | "MEDIA_IMAGE_NOT_AVAILABLE" | "MEDIA_IMAGE_TOO_LARGE" | "MEDIA_IMAGE_UNREADABLE" | "MESSAGING_CHAT_CLIENT_ID_CONFLICT" | "MESSAGING_CHAT_MESSAGE_TOO_LONG" | "MESSAGING_DIRECT_CLOSED" | "MESSAGING_DIRECT_NOT_FOUND" | "MESSAGING_NOTIFICATION_NOT_FOUND" | "MESSAGING_NOTIFICATION_STATUS_INVALID" | "MODERATION_ANNOUNCEMENT_NOT_FOUND" | "MODERATION_BUG_REPORT_INVALID" | "MODERATION_BUG_REPORT_NOT_FOUND" | "MODERATION_INVALID" | "MODERATION_NOTICE_NOT_FOUND" | "MODERATION_TELEGRAM_DISABLED" | "MODERATION_TELEGRAM_UNAUTHORIZED" | "PARTY_ACTIVITY_CONFLICT" | "PARTY_ALREADY_MEMBER" | "PARTY_APPLICANT_UNAVAILABLE" | "PARTY_APPLICATION_EXISTS" | "PARTY_APPLICATION_NOT_FOUND" | "PARTY_APPLICATION_NOT_PENDING" | "PARTY_CONCURRENT_CHANGE" | "PARTY_GUEST_NOT_ALLOWED" | "PARTY_IDLE_ACTION_EXPIRED" | "PARTY_INVALID" | "PARTY_JOIN_METHOD_INVALID" | "PARTY_KICK_LIMIT_REACHED" | "PARTY_LEADER_CANNOT_LEAVE" | "PARTY_MEMBER_NOT_FOUND" | "PARTY_NOT_FOUND" | "PARTY_NO_COMPATIBLE_SLOT" | "PARTY_PASSWORD_INCORRECT" | "PARTY_PASSWORD_NOT_REQUIRED" | "PARTY_PASSWORD_REQUIRED" | "PARTY_REPLACE_NEW_MEMBER" | "PARTY_REVISION_CONFLICT" | "PARTY_SLOT_CLOSED" | "PARTY_SLOT_CONFLICT" | "PARTY_SLOT_LIMIT" | "PARTY_SLOT_NOT_FOUND" | "PARTY_SLOT_OCCUPIED" | "PARTY_UNLINKED_NOT_ALLOWED" | "PARTY_VISIBILITY_CONFLICT" | "REQUEST_BODY_TOO_LARGE" | "REQUEST_IN_PROGRESS" | "REQUEST_METHOD_NOT_ALLOWED" | "REQUEST_NOT_FOUND" | "REQUEST_RATE_LIMITED" | "REQUEST_VALIDATION_FAILED" | "STATS_PRESENCE_UNAVAILABLE" | "SYSTEM_INTERNAL_ERROR" | "SYSTEM_SESSION_VERIFYING" | "SYSTEM_SHUTTING_DOWN";
        EventsCharacterUpdated: {
            /** Format: uuid */
            character_id: string;
            is_active: boolean;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            player_code: string | null;
        };
        EventsChatMessageCreated: {
            body?: string;
            body_html?: string;
            /** Format: date-time */
            created_at: string;
            message_id: string;
            sender: components["schemas"]["EventsChatSender"];
        };
        EventsChatSender: {
            /** Format: uuid */
            id: string;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            player_code: string | null;
        };
        EventsDirectRoomChanged: {
            /** Format: uuid */
            room_id: string;
        };
        EventsGuildAnnouncementChanged: {
            /** Format: uuid */
            announcement_id: string;
            /** Format: uuid */
            guild_id: string;
        };
        EventsGuildCreated: {
            /** Format: uuid */
            guild_id: string;
        };
        EventsGuildDisbanded: {
            /** Format: uuid */
            guild_id: string;
        };
        EventsGuildJoinRequestCreated: {
            /** Format: uuid */
            guild_id: string;
            /** Format: uuid */
            request_id: string;
        };
        EventsGuildJoinRequestReviewed: {
            /** Format: uuid */
            guild_id: string;
            reason: string | null;
            /** Format: uuid */
            request_id: string;
            status: components["schemas"]["GuildJoinRequestDecision"];
        };
        EventsGuildMatchAssigned: {
            character_ids: string[];
            /** Format: uuid */
            guild_id: string;
            /** Format: uuid */
            party_id: string;
            /** Format: uuid */
            run_id: string;
        };
        EventsGuildMatchCompleted: {
            /** Format: uuid */
            guild_id: string;
            /** Format: int64 */
            party_count: number;
            /** Format: uuid */
            run_id: string;
        };
        EventsGuildMemberJoined: {
            /** Format: uuid */
            account_id: string;
            /** Format: uuid */
            guild_id: string;
        };
        EventsGuildMemberLeft: {
            /** Format: uuid */
            account_id: string;
            /** Format: uuid */
            guild_id: string;
        };
        EventsGuildMemberRoleChanged: {
            /** Format: uuid */
            account_id: string;
            /** Format: uuid */
            guild_id: string;
            role: components["schemas"]["GuildRole"];
        };
        EventsGuildUpdated: {
            /** Format: uuid */
            guild_id: string;
        };
        EventsNotificationActor: {
            /** Format: uuid */
            id: string;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            player_code: string | null;
        };
        EventsNotificationCreated: {
            actor: components["schemas"]["EventsNotificationActor"] | null;
            /** Format: date-time */
            created_at: string;
            data: unknown;
            /** Format: uuid */
            notification_id: string;
            type: components["schemas"]["MessagingNotificationType"];
        };
        EventsPartiesChanged: {
            /** Format: uuid */
            party_id: string;
            /** Format: int64 */
            revision: number;
        };
        EventsPartyApplicationCancelled: {
            /** Format: uuid */
            application_id: string;
            /** Format: uuid */
            party_id: string;
        };
        EventsPartyApplicationCreated: {
            /** Format: uuid */
            application_id: string;
            /** Format: uuid */
            party_id: string;
        };
        EventsPartyClosed: {
            close_reason: components["schemas"]["PartyCloseReason"];
            /** Format: uuid */
            party_id: string;
            /** Format: int64 */
            revision: number;
        };
        EventsPartyIdleWarning: {
            /** Format: uuid */
            party_id: string;
            /** Format: int64 */
            revision: number;
            stage: components["schemas"]["PartyIdleStage"];
        };
        EventsPartyMemberJoined: {
            /** Format: uuid */
            party_id: string;
            /** Format: int64 */
            revision: number;
        };
        EventsPartyMemberLeft: {
            /** Format: uuid */
            party_id: string;
            /** Format: int64 */
            revision: number;
        };
        EventsPartyStatusChanged: {
            /** Format: uuid */
            party_id: string;
            /** Format: int64 */
            revision: number;
            status: components["schemas"]["PartyStatus"];
        };
        EventsPartyUpdated: {
            /** Format: uuid */
            party_id: string;
            /** Format: int64 */
            revision: number;
        };
        EventsSystemAnnouncementsChanged: Record<string, never>;
        EventsSystemNoticeUpdated: Record<string, never>;
        EventsSystemOnlineCharactersChanged: Record<string, never>;
        EventsSystemOnlineCount: {
            /** Format: int64 */
            online_count: number;
        };
        GuildAdminSummary: {
            /** Format: date-time */
            created_at: string;
            /** Format: date-time */
            disbanded_at: string | null;
            /** Format: uuid */
            id: string;
            is_active: boolean;
            /** Format: int32 */
            member_count: number;
            name: string;
        };
        GuildAnnouncementCreatedEvent: {
            data: components["schemas"]["EventsGuildAnnouncementChanged"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.announcement.created";
        };
        GuildAnnouncementDeletedEvent: {
            data: components["schemas"]["EventsGuildAnnouncementChanged"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.announcement.deleted";
        };
        GuildAnnouncementResponse: {
            /** Format: uuid */
            author_account_id: string | null;
            body_html: string;
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            guild_id: string;
            /** Format: uuid */
            id: string;
            pinned: boolean;
            title: string;
            /** Format: date-time */
            updated_at: string;
        };
        GuildAnnouncementUpdatedEvent: {
            data: components["schemas"]["EventsGuildAnnouncementChanged"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.announcement.updated";
        };
        GuildBossConfig: {
            enabled: boolean;
            job_slots: components["schemas"]["GuildJobSlotRule"][];
            /** Format: int32 */
            max_members: number;
            /** Format: int32 */
            min_level: number;
            /** Format: uuid */
            raid_target_id: string;
            raid_target_name: string;
            /** Format: date-time */
            updated_at: string;
        };
        GuildBossConfigItemRequest: {
            enabled: boolean;
            job_slots?: components["schemas"]["GuildJobSlotInputRequest"][];
            /** Format: int32 */
            max_members: number;
            /** Format: int32 */
            min_level: number;
            /** Format: uuid */
            raid_target_id: string;
        };
        GuildBossConfigList: {
            items: components["schemas"]["GuildBossConfig"][];
            next_cursor: string | null;
            require_discord: boolean;
        };
        GuildBossOverrideRequest: {
            /** Format: uuid */
            boss_id: string;
            job_slots?: components["schemas"]["GuildJobSlotInputRequest"][];
            /** Format: int32 */
            min_level?: number;
            /**
             * Format: int32
             * @description 不能超過該 BOSS 的 max_members。
             */
            min_members?: number;
        };
        GuildChangeGuildRoleRequest: {
            role: components["schemas"]["GuildRole"];
        };
        GuildCharacterPreference: {
            auto_schedule: boolean;
            boss_ids: string[];
            /** Format: uuid */
            character_id: string;
            character_name: string;
            confirmed_this_week: boolean;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            player_code: string | null;
            time_slots: number[];
            /** Format: date-time */
            updated_at: string;
        };
        GuildCreateAnnouncementRequest: {
            /** @description 原文最多 20000 字；清理後的 HTML 另外計算，可見文字 1–10000 字、HTML 最多 20000 字。 */
            body_html: string;
            pinned?: boolean;
            /** @description 去掉前後空白後不能是空的，也不能有零字元。 */
            title: string;
        };
        GuildCreateGuildRequest: {
            /**
             * Format: int32
             * @description 0 或 null 代表不限；更新時不能小於目前人數。
             */
            capacity?: number | null;
            /** @description 原文最多 4000 字；清理後的 HTML 另外計算，可見文字最多 2000 字、HTML 最多 4000 字；沒有可見文字時視為未填。 */
            description_html?: string;
            /** @description 本機圖檔的標準 Base64 字串，不含 data URI 前綴。限 PNG、JPEG、GIF 或 WebP，最多 512 KiB，長寬各不超過 4096 像素。上傳後任何人皆可讀取。省略或 null 使用內建 ICON。 */
            icon_base64?: string | null;
            join_mode: components["schemas"]["GuildJoinMode"];
            /**
             * Format: int32
             * @description 0 代表不限。
             */
            min_level?: number;
            /** @description 以原始輸入計算字數；去掉前後空白後不能是空的，也不能有控制字元。 */
            name: string;
            /** @description 只在 join_mode 為 PASSWORD 時使用，另有 72 位元組上限；空字串視為未設定。 */
            password?: string;
        };
        GuildCreatedEvent: {
            data: components["schemas"]["EventsGuildCreated"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.created";
        };
        GuildDetailResponse: {
            /** Format: int32 */
            capacity: number | null;
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            created_by: string | null;
            description_html: string | null;
            /** @description 上傳圖示的版本。null 時顯示內建 ICON，毋須發送圖片請求。有版本時在公開讀取網址附加 ?v={icon_version}。 */
            icon_version: string | null;
            /** Format: uuid */
            id: string;
            join_mode: components["schemas"]["GuildJoinMode"];
            /** Format: int32 */
            member_count: number;
            /** Format: int32 */
            min_level: number;
            my_role: components["schemas"]["GuildRole"] | null;
            name: string;
            officers: components["schemas"]["GuildMemberResponse"][];
            /** Format: date-time */
            updated_at: string;
        };
        GuildDisbandedEvent: {
            data: components["schemas"]["EventsGuildDisbanded"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.disbanded";
        };
        GuildGenerateRunRequest: {
            overrides?: components["schemas"]["GuildPartyOverrideRequest"][];
            /** Format: int32 */
            revision: number;
        };
        GuildJobSlotInputRequest: {
            /**
             * Format: int32
             * @description 最少人數，不能超過該 BOSS 的 max_members；同一 BOSS 所有 job_slots 的 count 總和不能超過 max_members。
             */
            count: number;
            /** @description 不能重複，每個職業必須存在。 */
            job_class_ids: number[];
            /**
             * Format: int32
             * @description 最多人數，不能小於 count、不能超過該 BOSS 的 max_members；省略時等於 count。
             */
            max_count?: number | null;
        };
        GuildJobSlotRule: {
            /** Format: int32 */
            count: number;
            job_class_ids: number[];
            /** Format: int32 */
            max_count: number;
        };
        GuildJoinGuildRequest: {
            /** @description 另有 72 位元組上限；只有公會是密碼加入時才用來驗證。 */
            password?: string;
        };
        GuildJoinGuildResponse: {
            status: components["schemas"]["GuildJoinStatus"];
        };
        /** @enum {string} */
        GuildJoinMode: "OPEN" | "PASSWORD" | "APPROVAL";
        GuildJoinRequestCreatedEvent: {
            data: components["schemas"]["EventsGuildJoinRequestCreated"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.join_request.created";
        };
        /** @enum {string} */
        GuildJoinRequestDecision: "ACCEPTED" | "REJECTED";
        GuildJoinRequestReviewedEvent: {
            data: components["schemas"]["EventsGuildJoinRequestReviewed"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.join_request.reviewed";
        };
        /** @enum {string} */
        GuildJoinStatus: "PENDING" | "JOINED";
        GuildMatchAssignedEvent: {
            data: components["schemas"]["EventsGuildMatchAssigned"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.match.assigned";
        };
        GuildMatchCandidate: {
            /** Format: uuid */
            account_id: string;
            auto_schedule: boolean;
            boss_ids: string[];
            /** Format: uuid */
            character_id: string;
            character_name: string;
            confirmed_this_week: boolean;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            member_role: components["schemas"]["GuildRole"];
            player_code: string | null;
            time_slots: number[];
            /** Format: date-time */
            updated_at: string;
        };
        GuildMatchCandidatesResult: {
            /** Format: date-time */
            cycle_end: string;
            /** Format: date-time */
            cycle_start: string;
            items: components["schemas"]["GuildMatchCandidate"][];
            next_cursor: string | null;
        };
        GuildMatchCompletedEvent: {
            data: components["schemas"]["EventsGuildMatchCompleted"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.match.completed";
        };
        GuildMatchExclusion: {
            /** Format: uuid */
            character_id: string;
            reason: components["schemas"]["GuildMatchReason"];
        };
        GuildMatchHistoryItem: {
            /** Format: date-time */
            cycle_end: string;
            /** Format: date-time */
            cycle_start: string;
            /** Format: date-time */
            generated_at: string;
            /** Format: uuid */
            id: string;
            mode: components["schemas"]["GuildMatchMode"];
            parties: components["schemas"]["GuildMatchPartySummary"][];
            status: components["schemas"]["GuildMatchStatus"];
        };
        /** @enum {string} */
        GuildMatchMode: "MANUAL" | "SCHEDULED";
        GuildMatchParty: {
            /** Format: uuid */
            boss_id: string;
            /** Format: uuid */
            leader_character_id: string;
            /** Format: int32 */
            min_level: number;
            /** Format: int32 */
            min_members: number;
            /** Format: uuid */
            party_id: string | null;
            /** Format: date-time */
            scheduled_at: string;
            slots: components["schemas"]["GuildMatchSlot"][];
            /** Format: int64 */
            time_slot: number;
        };
        GuildMatchPartySummary: {
            /** Format: uuid */
            boss_id: string;
            /** Format: uuid */
            party_id: string;
            /** Format: date-time */
            scheduled_at: string;
        };
        /** @enum {string} */
        GuildMatchReason: "ALREADY_ASSIGNED" | "DISCORD_REQUIRED" | "NOT_PARTICIPATING" | "NO_ELIGIBLE_BOSS" | "INSUFFICIENT_CANDIDATES" | "JOB_REQUIREMENTS_UNMET";
        GuildMatchResult: {
            /** Format: date-time */
            cycle_end: string;
            /** Format: date-time */
            cycle_start: string;
            /** Format: uuid */
            id: string | null;
            mode: components["schemas"]["GuildMatchMode"];
            parties: components["schemas"]["GuildMatchParty"][];
            /** Format: int32 */
            revision?: number;
            skipped: components["schemas"]["GuildMatchExclusion"][];
            status?: components["schemas"]["GuildMatchStatus"];
            unmatched: components["schemas"]["GuildMatchExclusion"][];
        };
        GuildMatchSlot: {
            /** Format: uuid */
            character_id: string | null;
            job_class_ids: number[];
            required: boolean;
        };
        /** @enum {string} */
        GuildMatchStatus: "DRAFT" | "GENERATED" | "CANCELLED";
        GuildMemberJoinedEvent: {
            data: components["schemas"]["EventsGuildMemberJoined"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.member_joined";
        };
        GuildMemberLeftEvent: {
            data: components["schemas"]["EventsGuildMemberLeft"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.member_left";
        };
        GuildMemberResponse: {
            /** Format: uuid */
            account_id: string;
            display_name: string | null;
            /** Format: date-time */
            joined_at: string;
            /** @description display_name 所屬角色的玩家代碼。尚未填寫時為 null。 */
            player_code: string | null;
            role: components["schemas"]["GuildRole"];
        };
        GuildMemberRoleChangedEvent: {
            data: components["schemas"]["EventsGuildMemberRoleChanged"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.member_role_changed";
        };
        GuildMyGuildItem: {
            /** Format: int32 */
            capacity: number | null;
            /** Format: date-time */
            created_at: string;
            description_html: string | null;
            /** @description 上傳圖示的版本。null 時顯示內建 ICON，毋須發送圖片請求。有版本時在公開讀取網址附加 ?v={icon_version}。 */
            icon_version: string | null;
            /** Format: uuid */
            id: string;
            join_mode: components["schemas"]["GuildJoinMode"];
            /** Format: date-time */
            joined_at: string;
            /** Format: int32 */
            member_count: number;
            /** Format: int32 */
            min_level: number;
            my_role: components["schemas"]["GuildRole"];
            name: string;
            /** Format: date-time */
            updated_at: string;
        };
        GuildMyPreferencesResult: {
            /** Format: date-time */
            cycle_end: string;
            /** Format: date-time */
            cycle_start: string;
            items: components["schemas"]["GuildCharacterPreference"][];
            next_cursor: string | null;
        };
        GuildPartyOverrideRequest: {
            /** @description 數量必須等於該草稿隊伍的席位數；手動指派不受角色偏好限制。 */
            character_ids: (string | null)[];
            /**
             * Format: uuid
             * @description 必須是該隊伍的成員。
             */
            leader_character_id: string;
            /**
             * Format: int64
             * @description 必須小於草稿的隊伍數，且不能重複。
             */
            party_index: number;
        };
        GuildPendingRequestItem: {
            /** Format: uuid */
            account_id: string;
            /** Format: date-time */
            created_at: string;
            display_name: string | null;
            /** Format: uuid */
            id: string;
            /** @description display_name 所屬角色的玩家代碼。尚未填寫時為 null。 */
            player_code: string | null;
        };
        GuildPreferenceItemRequest: {
            auto_schedule?: boolean;
            /** @description 必須是公會已啟用的 BOSS；重複的值會合併。 */
            boss_ids: string[];
            /** Format: uuid */
            character_id: string;
            confirmed_this_week?: boolean;
            /** @description 每個值必須介於 0 到 335；重複的值會合併。 */
            time_slots: number[];
        };
        GuildReplaceBossConfigsRequest: {
            items: components["schemas"]["GuildBossConfigItemRequest"][];
            require_discord?: boolean;
        };
        GuildReplacePreferencesRequest: {
            /** @description 同一角色出現多次時合併為一筆。 */
            items: components["schemas"]["GuildPreferenceItemRequest"][];
        };
        /** @enum {string} */
        GuildReviewAction: "accept" | "reject";
        GuildReviewJoinRequest: {
            action: components["schemas"]["GuildReviewAction"];
            /** @description 只在 action 為 reject 時可填，不能有零字元。 */
            reason?: string | null;
        };
        /** @enum {string} */
        GuildRole: "LEADER" | "OFFICER" | "MEMBER";
        GuildRunMatchRequest: {
            boss_ids?: string[];
            cycle?: string;
            dry_run: boolean;
            overrides?: components["schemas"]["GuildBossOverrideRequest"][];
        };
        GuildSummaryResponse: {
            /** Format: int32 */
            capacity: number | null;
            /** Format: date-time */
            created_at: string;
            description_html: string | null;
            /** @description 上傳圖示的版本。null 時顯示內建 ICON，毋須發送圖片請求。有版本時在公開讀取網址附加 ?v={icon_version}。 */
            icon_version: string | null;
            /** Format: uuid */
            id: string;
            join_mode: components["schemas"]["GuildJoinMode"];
            /** Format: int32 */
            member_count: number;
            /** Format: int32 */
            min_level: number;
            name: string;
            /** Format: date-time */
            updated_at: string;
        };
        GuildTransferLeadershipRequest: {
            /** Format: uuid */
            account_id: string;
        };
        GuildUpdateAnnouncementRequest: {
            /** @description 原文最多 20000 字；清理後的 HTML 另外計算，可見文字 1–10000 字、HTML 最多 20000 字。 */
            body_html?: string;
            pinned?: boolean;
            /** @description 去掉前後空白後不能是空的，也不能有零字元。 */
            title?: string;
        };
        GuildUpdateGuildRequest: {
            /**
             * Format: int32
             * @description 0 或 null 代表不限；更新時不能小於目前人數。
             */
            capacity?: number | null;
            /** @description 原文最多 4000 字；清理後的 HTML 另外計算，可見文字最多 2000 字、HTML 最多 4000 字；沒有可見文字時視為未填。 */
            description_html?: string | null;
            /** @description 本機圖檔的標準 Base64 字串，不含 data URI 前綴。限 PNG、JPEG、GIF 或 WebP，最多 512 KiB，長寬各不超過 4096 像素。上傳後任何人皆可讀取。省略保留原設定，傳 null 恢復內建 ICON。 */
            icon_base64?: string | null;
            join_mode?: components["schemas"]["GuildJoinMode"];
            /**
             * Format: int32
             * @description 0 代表不限。
             */
            min_level?: number | null;
            /** @description 以原始輸入計算字數；去掉前後空白後不能是空的，也不能有控制字元。 */
            name?: string;
            /** @description 只在 join_mode 為 PASSWORD 時使用，另有 72 位元組上限；空字串視為未設定。 */
            password?: string | null;
        };
        GuildUpdatedEvent: {
            data: components["schemas"]["EventsGuildUpdated"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "guild.updated";
        };
        HttpxProblemField: {
            code: string;
            field: string;
            message?: string;
        };
        IdentityAccountItem: {
            /** Format: uuid */
            id: string;
            kind: components["schemas"]["IdentityAccountKind"];
        };
        /** @enum {string} */
        IdentityAccountKind: "MEMBER" | "GUEST";
        IdentityBan: {
            /**
             * Format: uuid
             * @description 本輪對象是平台會員帳號時才有。
             */
            account_id?: string | null;
            /** Format: uuid */
            banned_by: string | null;
            /** Format: date-time */
            banned_until: string | null;
            /** Format: date-time */
            created_at: string;
            /** @description 本輪對象是 Discord 身分時才有。 */
            discord_id?: string;
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            lifted_at: string | null;
            /** Format: uuid */
            lifted_by: string | null;
            reason: string | null;
            status: components["schemas"]["IdentityBanStatus"];
        };
        /** @enum {string} */
        IdentityBanStatus: "ACTIVE" | "EXPIRED" | "LIFTED";
        IdentityCharacterItem: {
            /** Format: uuid */
            id: string;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            /** @description 公開的遊戲玩家代碼。訪客或尚未填寫的角色為 null，不能用來登入。 */
            player_code: string | null;
        };
        IdentityCharacterList: {
            items: components["schemas"]["IdentityCharacterResponse"][];
            next_cursor: string | null;
        };
        IdentityCharacterResponse: {
            /** Format: date-time */
            created_at: string;
            /** @description 上傳圖示的版本。null 時顯示內建 ICON，毋須發送圖片請求。有版本時在公開讀取網址附加 ?v={icon_version}。 */
            icon_version: string | null;
            /** Format: uuid */
            id: string;
            is_active: boolean;
            is_primary: boolean;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            /** @description 公開的遊戲玩家代碼。訪客、尚未填寫或已釋放時為 null，不能用來登入。 */
            player_code: string | null;
            /** Format: date-time */
            updated_at: string;
        };
        IdentityCreateCharacterRequest: {
            /** @description 本機圖檔的標準 Base64 字串，不含 data URI 前綴。限 PNG、JPEG、GIF 或 WebP，最多 512 KiB，長寬各不超過 4096 像素。上傳後任何人皆可讀取。省略或 null 使用內建 ICON。 */
            icon_base64?: string | null;
            /**
             * Format: int32
             * @description 必須是存在的職業。
             */
            job_class_id: number;
            /** Format: int64 */
            level: number;
            /** @description 名稱長度以原始輸入的字元數計算，上限 20 字；去掉前後空白後不能是空的，儲存的是去掉前後空白後的值。 */
            name: string;
            /** @description 遊戲中的玩家代碼。去除頭尾空白後須為 6 到 8 碼半形英數字，統一大寫，全站唯一，不能用來登入。 */
            player_code: string;
        };
        IdentityCreateGuestRequest: {
            /**
             * Format: int32
             * @description 必須是存在的職業。
             */
            job_class_id: number;
            /** Format: int64 */
            level: number;
            /** @description 名稱長度以原始輸入的字元數計算，上限 20 字；去掉前後空白後不能是空的，儲存的是去掉前後空白後的值。 */
            name: string;
        };
        IdentityDevSessionRequest: {
            /** @description 去掉頭尾空白後須為 4 到 16 個半形英數字，小寫字母會轉成大寫，不分大小寫。帳號不存在時會建立 PIN 為 1234 的會員與主角色。 */
            account_name: string;
            is_admin?: boolean | null;
            /**
             * Format: int32
             * @description 省略時用預設值，有給時依訪客規則檢查。必須是存在的職業。
             */
            job_class_id?: number | null;
            /**
             * Format: int64
             * @description 省略時用預設值，有給時依訪客規則檢查。
             */
            level?: number | null;
            /** @description 省略時用預設值，有給時依訪客規則檢查。名稱長度以原始輸入的字元數計算，上限 20 字；去掉前後空白後不能是空的，儲存的是去掉前後空白後的值。 */
            name?: string | null;
        };
        IdentityDevSessionResponse: {
            account: components["schemas"]["IdentityMeAccount"];
            character: components["schemas"]["IdentityCharacterItem"] | null;
        };
        IdentityDiscordAuthorizeResponse: {
            authorize_url: string;
        };
        /** @enum {string} */
        IdentityDiscordIntent: "login" | "link";
        IdentityDiscordLoginResponse: {
            account: components["schemas"]["IdentityMeAccount"];
            character: components["schemas"]["IdentityCharacterItem"] | null;
            guest_ended: components["schemas"]["IdentityGuestEndedResponse"] | null;
            /**
             * Format: date-time
             * @description 僅 callback 回傳 202 時提供，逾期須重新取得 Discord 授權。
             */
            upgrade_expires_at: string | null;
            /**
             * Format: uuid
             * @description 僅 callback 回傳 202 時提供。確認角色資料後連同原訪客 session 與授權 cookie 送往升級端點。
             */
            upgrade_id: string | null;
        };
        IdentityDiscordUpgradeRequest: {
            /**
             * Format: int32
             * @description 必須是存在的職業。
             */
            job_class_id: number;
            /** Format: int64 */
            level: number;
            /** @description 名稱長度以原始輸入的字元數計算，上限 20 字；去掉前後空白後不能是空的，儲存的是去掉前後空白後的值。 */
            name: string;
            /** @description 遊戲中的玩家代碼。去除頭尾空白後須為 6 到 8 碼半形英數字，統一大寫，全站唯一，不能用來登入。 */
            player_code: string;
            /**
             * Format: uuid
             * @description 此次 callback 回傳的升級授權編號，須搭配原訪客 session 與授權 cookie。
             */
            upgrade_id: string;
        };
        IdentityGuestEndedResponse: {
            /** Format: int64 */
            cancelled_applications: number;
            left_party: boolean;
        };
        IdentityGuestSessionResponse: {
            account: components["schemas"]["IdentityAccountItem"];
            character: components["schemas"]["IdentityCharacterItem"];
        };
        IdentityLinkDiscordRequest: {
            code: string;
            state: string;
        };
        IdentityLinkDiscordResponse: {
            login_methods: components["schemas"]["IdentityLoginMethods"];
        };
        IdentityLoginMethods: {
            discord: boolean;
            pin: boolean;
        };
        IdentityMeAccount: {
            /** Format: uuid */
            id: string;
            is_admin: boolean;
            kind: components["schemas"]["IdentityAccountKind"];
        };
        IdentityMeCurrentCharacter: {
            /** @description 上傳圖示的版本。null 時顯示內建 ICON，毋須發送圖片請求。有版本時在公開讀取網址附加 ?v={icon_version}。 */
            icon_version: string | null;
            /** Format: uuid */
            id: string;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            /** @description 公開的遊戲玩家代碼。訪客或尚未填寫的角色為 null，不能用來登入。 */
            player_code: string | null;
            /** Format: date-time */
            updated_at: string;
        };
        IdentityMeResponse: {
            account: components["schemas"]["IdentityOwnAccount"];
            character: components["schemas"]["IdentityMeCurrentCharacter"] | null;
            login_methods: components["schemas"]["IdentityLoginMethods"];
            session: components["schemas"]["IdentitySessionItem"];
        };
        IdentityOnlineCharacter: {
            /** Format: uuid */
            id: string;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            player_code: string | null;
        };
        IdentityOwnAccount: {
            /** @description 只有本人能查看的註冊帳號，設定後不能變更。訪客或尚未設定快速登入時為 null。 */
            account_name: string | null;
            /** Format: uuid */
            id: string;
            is_admin: boolean;
            kind: components["schemas"]["IdentityAccountKind"];
        };
        /** @enum {string} */
        IdentityQuickLoginIntent: "register" | "login";
        IdentityQuickLoginRequest: {
            /** @description 註冊帳號。去掉頭尾空白後須為 4 到 16 個半形英數字，小寫字母會轉成大寫，不分大小寫。全站唯一，設定後不能變更。 */
            account_name: string;
            /** @description register 只註冊：訪客原地升級並沿用角色，其他身分建立沒有角色的新會員。帳號已占用時回 409 IDENTITY_ACCOUNT_NAME_TAKEN，原身分不變，請更換帳號重試。login 只登入既有會員，查無帳號或 PIN 錯誤回 401 IDENTITY_INVALID_CREDENTIALS。 */
            intent: components["schemas"]["IdentityQuickLoginIntent"];
            /**
             * Format: int32
             * @description 只在訪客以 register 原地升級時必填，其他身分註冊時提供會回 400，登入時忽略。必須是存在的職業。
             */
            job_class_id?: number | null;
            /**
             * Format: int64
             * @description 只在訪客以 register 原地升級時必填，其他身分註冊時提供會回 400，登入時忽略。
             */
            level?: number | null;
            /** @description 只在訪客以 register 原地升級時必填，其他身分註冊時提供會回 400，登入時忽略。名稱長度以原始輸入的字元數計算，上限 20 字；去掉前後空白後不能是空的，儲存的是去掉前後空白後的值。 */
            name?: string | null;
            /** @description 4 到 6 位半形數字，不去除空白。 */
            pin: string;
            /** @description 只在訪客以 register 原地升級時必填，其他身分註冊時提供會回 400，登入時忽略。去除頭尾空白後須為 6 到 8 碼半形英數字，統一大寫，全站唯一。 */
            player_code?: string | null;
        };
        IdentityQuickLoginResponse: {
            account: components["schemas"]["IdentityMeAccount"];
            character: components["schemas"]["IdentityCharacterItem"] | null;
            guest_ended: components["schemas"]["IdentityGuestEndedResponse"] | null;
        };
        /** @enum {string} */
        IdentityQuickLoginStatus: "AVAILABLE" | "REQUIRES_PIN";
        IdentityQuickLoginStatusResponse: {
            account_name: string;
            status: components["schemas"]["IdentityQuickLoginStatus"];
        };
        IdentitySessionItem: {
            /** Format: date-time */
            absolute_expires_at: string | null;
            /** Format: date-time */
            expires_at: string;
        };
        IdentityUpdateCharacterRequest: {
            /** @description 本機圖檔的標準 Base64 字串，不含 data URI 前綴。限 PNG、JPEG、GIF 或 WebP，最多 512 KiB，長寬各不超過 4096 像素。上傳後任何人皆可讀取。省略保留原設定，傳 null 恢復內建 ICON。 */
            icon_base64?: string | null;
            is_active?: boolean;
            /**
             * Format: int32
             * @description 有傳時才檢查。必須是存在的職業。
             */
            job_class_id?: number;
            /** Format: int64 */
            level?: number;
            /** @description 有傳時才檢查。名稱長度以原始輸入的字元數計算，上限 20 字；去掉前後空白後不能是空的，儲存的是去掉前後空白後的值。 */
            name?: string;
            /** @description 限會員。去除頭尾空白後須為 6 到 8 碼半形英數字，統一大寫。修改後立即釋放舊碼，不可清空。編輯或重新啟用無碼角色時必填。 */
            player_code?: string;
        };
        IdentityUpdatePINRequest: {
            /** @description 註冊帳號。第一次設定 PIN 時必填，去掉頭尾空白後須為 4 到 16 個半形英數字，小寫字母會轉成大寫，不分大小寫。帳號已被使用時回 409，PIN 也不會寫入。設定後不能變更，之後修改 PIN 不可提供。 */
            account_name?: string | null;
            /** @description 目前的 PIN。帳號已設定 PIN 時必填，第一次設定時不需要。錯誤次數與快速登入共用節流。 */
            current_pin?: string | null;
            /** @description 新的 PIN，4 到 6 位半形數字，不去除空白。 */
            pin: string;
        };
        IdentityUpdateSessionRequest: {
            /** Format: uuid */
            current_character_id: string;
        };
        IdentityUpdateSessionResponse: {
            character: components["schemas"]["IdentityCharacterResponse"];
        };
        ListCatalogJobClassItem: {
            items: components["schemas"]["CatalogJobClassItem"][];
            next_cursor: string | null;
        };
        ListCatalogMapItem: {
            items: components["schemas"]["CatalogMapItem"][];
            next_cursor: string | null;
        };
        ListCatalogRaidTargetItem: {
            items: components["schemas"]["CatalogRaidTargetItem"][];
            next_cursor: string | null;
        };
        MessagingActorProfile: {
            /** Format: uuid */
            id: string;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            player_code: string | null;
        };
        /** @enum {string} */
        MessagingDeleteStatus: "read";
        MessagingDirectCard: {
            /** Format: uuid */
            id: string;
            peer: components["schemas"]["EventsChatSender"] | null;
            peer_left: boolean;
            /** Format: int64 */
            unread_count: number;
            /** Format: date-time */
            updated_at: string;
        };
        MessagingGuildMessage: {
            body_html: string;
            /** Format: date-time */
            created_at: string;
            message_id: string;
            sender: components["schemas"]["EventsChatSender"];
        };
        MessagingMarkAllReadResponse: {
            /** Format: int64 */
            updated_count: number;
        };
        MessagingMarkReadRequest: {
            read: boolean;
        };
        MessagingMessageAck: {
            /** Format: date-time */
            created_at: string;
            message_id: string;
        };
        MessagingNotificationItem: {
            actor: components["schemas"]["MessagingActorProfile"] | null;
            /** Format: date-time */
            created_at: string;
            data: unknown;
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            read_at: string | null;
            type: components["schemas"]["MessagingNotificationType"];
        };
        /** @enum {string} */
        MessagingNotificationType: "party.application_accepted" | "party.application_rejected" | "party.application_auto_cancelled" | "guild.join_request_reviewed" | "party.application_created" | "party.member_joined" | "party.member_left" | "party.member_kicked" | "party.member_removed" | "party.closed" | "party.idle_warning";
        MessagingOpenDirectRequest: {
            /** Format: uuid */
            character_id: string;
        };
        MessagingReadDirectRequest: {
            /** @description 正整數，不能有前導零。 */
            message_id: string;
        };
        MessagingSendChatRequest: {
            /** @description 只用在大廳、隊伍與私訊房，公會房不能帶。去掉前後空白後最多 2000 字，原文不能含 NUL。只有空白的訊息不儲存也不廣播，只回不含 data 的 ack，不計入發言頻率。 */
            body?: string;
            /** @description 只用在公會房。清洗後的 HTML 最多 20000 字，可見文字 1–10000 字。 */
            body_html?: string;
            /** Format: uuid */
            client_msg_id: string;
            room: string;
        };
        MessagingUnreadCountResponse: {
            /** Format: int64 */
            unread_count: number;
        };
        ModerationAdminAnnouncement: {
            active: boolean;
            content: string;
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            created_by: string | null;
            /** Format: uuid */
            id: string;
            pinned: boolean;
        };
        ModerationAdminBugReport: {
            contact: string | null;
            /** Format: date-time */
            created_at: string;
            description: string;
            developer_reply: string | null;
            /** Format: date-time */
            hidden_at: string | null;
            /** Format: uuid */
            hidden_by: string | null;
            hidden_reason: string | null;
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            reporter_account_id: string | null;
            status: components["schemas"]["ModerationBugReportStatus"];
            title: string;
            /** Format: date-time */
            updated_at: string;
            visibility: components["schemas"]["ModerationReportVisibility"];
        };
        ModerationAdminNotice: {
            active: boolean;
            content: string;
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            created_by: string | null;
            /** Format: uuid */
            id: string;
        };
        ModerationAdminStatsResponse: {
            /** Format: int64 */
            active_parties: number;
            /** Format: int64 */
            total_users: number;
        };
        ModerationAnnouncement: {
            content: string;
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            id: string;
            pinned: boolean;
        };
        ModerationBanRequest: {
            /**
             * Format: uuid
             * @description 與 discord_id 必須擇一。指定現有平台會員的帳號 ID。
             */
            account_id?: string | null;
            /**
             * Format: date-time
             * @description 必須晚於目前時間；未填代表永久封禁。
             */
            banned_until?: string | null;
            /** @description 與 account_id 必須擇一。1 到 64 位半形數字，不能有前導零。 */
            discord_id?: string | null;
            /** @description 原因長度以原始輸入的字元數計算，上限 500 字；只有空白時視為未填。 */
            reason?: string | null;
        };
        ModerationBugReport: {
            /** Format: date-time */
            created_at: string;
            description: string;
            developer_reply: string | null;
            /** Format: uuid */
            id: string;
            status: components["schemas"]["ModerationBugReportStatus"];
            title: string;
            /** Format: date-time */
            updated_at: string;
        };
        /** @enum {string} */
        ModerationBugReportStatus: "OPEN" | "IN_PROGRESS" | "COMPLETED";
        ModerationCreateAnnouncementRequest: {
            active?: boolean;
            /** @description 內容長度以原始輸入的字元數計算，上限 4000 字；不能只有空白，也不能含 NUL 字元。 */
            content: string;
            pinned?: boolean;
        };
        ModerationNotice: {
            content: string;
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            id: string;
        };
        ModerationPutAnnouncementRequest: {
            /** @description 內容長度以原始輸入的字元數計算，上限 4000 字；不能只有空白，也不能含 NUL 字元。 */
            content: string;
        };
        ModerationPutNoticeRequest: {
            /** @description 內容長度以原始輸入的字元數計算，上限 240 字；不能只有空白，也不能含 NUL 字元。 */
            content: string;
        };
        /** @enum {string} */
        ModerationReportVisibility: "PUBLIC" | "HIDDEN";
        ModerationSubmitBugReportRequest: {
            /** @description 聯絡方式長度以原始輸入的字元數計算，上限 128 字；只有空白時視為未填。 */
            contact?: string | null;
            /** @description 描述長度以原始輸入的字元數計算，上限 2000 字；不能只有空白，也不能含 NUL 字元。 */
            description: string;
            /** @description 標題長度以原始輸入的字元數計算，上限 128 字；不能只有空白，也不能含 NUL 字元。 */
            title: string;
        };
        ModerationUpdateAnnouncementRequest: {
            active?: boolean;
            /** @description 有傳時才檢查：長度以原始輸入的字元數計算，上限 4000 字；不能只有空白，也不能含 NUL 字元。 */
            content?: string;
            pinned?: boolean;
        };
        ModerationUpdateBugReportRequest: {
            /** @description 回覆長度以原始輸入的字元數計算，上限 2000 字；不能只有空白，也不能含 NUL 字元；傳 null 代表清除回覆。 */
            developer_reply?: string | null;
            /** @description 限隱藏時傳入，不能全空白。傳 null 清除原因。 */
            hidden_reason?: string | null;
            status?: components["schemas"]["ModerationBugReportStatus"];
            /** @description PUBLIC 恢復公開，HIDDEN 隱藏。省略時保留原公開範圍。 */
            visibility?: components["schemas"]["ModerationReportVisibility"];
        };
        NotificationCreatedEvent: {
            data: components["schemas"]["EventsNotificationCreated"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "notification.created";
        };
        PageEventsChatMessageCreated: {
            items: components["schemas"]["EventsChatMessageCreated"][];
            next_cursor: string | null;
        };
        PageGuildAdminSummary: {
            items: components["schemas"]["GuildAdminSummary"][];
            next_cursor: string | null;
        };
        PageGuildAnnouncementResponse: {
            items: components["schemas"]["GuildAnnouncementResponse"][];
            next_cursor: string | null;
        };
        PageGuildMatchHistoryItem: {
            items: components["schemas"]["GuildMatchHistoryItem"][];
            next_cursor: string | null;
        };
        PageGuildMemberResponse: {
            items: components["schemas"]["GuildMemberResponse"][];
            next_cursor: string | null;
        };
        PageGuildMyGuildItem: {
            items: components["schemas"]["GuildMyGuildItem"][];
            next_cursor: string | null;
        };
        PageGuildPendingRequestItem: {
            items: components["schemas"]["GuildPendingRequestItem"][];
            next_cursor: string | null;
        };
        PageGuildSummaryResponse: {
            items: components["schemas"]["GuildSummaryResponse"][];
            next_cursor: string | null;
        };
        PageIdentityBan: {
            items: components["schemas"]["IdentityBan"][];
            next_cursor: string | null;
        };
        PageIdentityOnlineCharacter: {
            items: components["schemas"]["IdentityOnlineCharacter"][];
            next_cursor: string | null;
        };
        PageMessagingDirectCard: {
            items: components["schemas"]["MessagingDirectCard"][];
            next_cursor: string | null;
        };
        PageMessagingGuildMessage: {
            items: components["schemas"]["MessagingGuildMessage"][];
            next_cursor: string | null;
        };
        PageMessagingNotificationItem: {
            items: components["schemas"]["MessagingNotificationItem"][];
            next_cursor: string | null;
        };
        PageModerationAdminAnnouncement: {
            items: components["schemas"]["ModerationAdminAnnouncement"][];
            next_cursor: string | null;
        };
        PageModerationAdminBugReport: {
            items: components["schemas"]["ModerationAdminBugReport"][];
            next_cursor: string | null;
        };
        PageModerationAnnouncement: {
            items: components["schemas"]["ModerationAnnouncement"][];
            next_cursor: string | null;
        };
        PageModerationBugReport: {
            items: components["schemas"]["ModerationBugReport"][];
            next_cursor: string | null;
        };
        PagePartyAdminSummary: {
            items: components["schemas"]["PartyAdminSummary"][];
            next_cursor: string | null;
        };
        PagePartyGuildScheduleItem: {
            items: components["schemas"]["PartyGuildScheduleItem"][];
            next_cursor: string | null;
        };
        PagePartyMyApplicationResponse: {
            items: components["schemas"]["PartyMyApplicationResponse"][];
            next_cursor: string | null;
        };
        PagePartyPendingApplicationResponse: {
            items: components["schemas"]["PartyPendingApplicationResponse"][];
            next_cursor: string | null;
        };
        PagePartySummaryResponse: {
            items: components["schemas"]["PartySummaryResponse"][];
            next_cursor: string | null;
        };
        PartiesChangedEvent: {
            data: components["schemas"]["EventsPartiesChanged"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "parties.changed";
        };
        PartyAdminSummary: {
            close_reason: components["schemas"]["PartyCloseReason"] | null;
            /** Format: date-time */
            closed_at: string | null;
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            guild_id: string | null;
            /** Format: uuid */
            id: string;
            kind: components["schemas"]["PartyKind"];
            scope: components["schemas"]["PartyScope"];
            status: components["schemas"]["PartyStatus"];
            target_name: string;
            title: string;
            type: components["schemas"]["PartyType"];
        };
        PartyApplicationCancelledEvent: {
            data: components["schemas"]["EventsPartyApplicationCancelled"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "party.application_cancelled";
        };
        PartyApplicationCreatedEvent: {
            data: components["schemas"]["EventsPartyApplicationCreated"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "party.application_created";
        };
        PartyApplicationResponse: {
            /** Format: uuid */
            character_id: string;
            /** Format: date-time */
            created_at: string;
            /** Format: date-time */
            decided_at: string | null;
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            party_id: string;
            /** Format: uuid */
            preferred_slot_id: string | null;
            status: components["schemas"]["PartyApplicationStatus"];
        };
        /** @enum {string} */
        PartyApplicationStatus: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED";
        PartyApplyRequest: {
            /** Format: uuid */
            character_id: string;
            password?: string;
            /** Format: uuid */
            preferred_slot_id?: string | null;
        };
        /** @enum {string} */
        PartyCloseReason: "LEADER_CLOSED" | "ADMIN" | "IDLE_TIMEOUT" | "LEADER_EXPIRED" | "EMPTY" | "GUILD_DISBANDED";
        PartyClosedEvent: {
            data: components["schemas"]["EventsPartyClosed"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "party.closed";
        };
        PartyCreatePartyRequest: {
            allow_unlinked?: boolean | null;
            channel?: string | null;
            /** Format: uuid */
            guild_id?: string | null;
            kind: components["schemas"]["PartyKind"];
            /** Format: uuid */
            leader_character_id: string;
            note?: string;
            /** @description requires_password 為 true 時必須為 1 至 20 字，否則必須是空字串。 */
            password?: string;
            requires_approval?: boolean;
            requires_password?: boolean;
            /** Format: date-time */
            scheduled_at?: string | null;
            scope: components["schemas"]["PartyScope"];
            slots?: components["schemas"]["PartySlotRequest"][];
            /** @description 自訂目標名稱，以原始輸入計算字數，去掉前後空白後不能是空的；只在類型為 BOSS 或 GROUP 時使用，並與 target_raid_id 二擇一，TRAINING 必須為 null。 */
            target_custom_name?: string | null;
            /** Format: int32 */
            target_map_id?: number | null;
            /** Format: uuid */
            target_raid_id?: string | null;
            /** @description 標題，以原始輸入計算字數，去掉前後空白後不能是空的。 */
            title?: string;
            type: components["schemas"]["PartyType"];
        };
        PartyDetailResponse: {
            /** Format: date-time */
            active_until: string;
            allow_unlinked: boolean;
            channel: string | null;
            close_reason: components["schemas"]["PartyCloseReason"] | null;
            /** Format: date-time */
            closed_at: string | null;
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            guild_id?: string | null;
            hidden_reason: components["schemas"]["PartyHiddenReason"] | null;
            /** Format: uuid */
            id: string;
            kind: components["schemas"]["PartyKind"];
            note: string;
            password: string | null;
            requires_approval: boolean;
            requires_password: boolean;
            /** Format: int64 */
            revision: number;
            /** Format: date-time */
            scheduled_at: string | null;
            scope: components["schemas"]["PartyScope"];
            slots: components["schemas"]["PartySlotResponse"][];
            status: components["schemas"]["PartyStatus"];
            target: components["schemas"]["PartyTargetResponse"];
            timing: components["schemas"]["PartyTiming"];
            title: string;
            type: components["schemas"]["PartyType"];
            /** Format: date-time */
            updated_at: string;
            viewer: components["schemas"]["PartyViewerResponse"];
        };
        PartyGuildScheduleItem: {
            /** Format: uuid */
            boss_id: string | null;
            /** Format: uuid */
            character_id: string;
            character_name: string;
            /** Format: uuid */
            party_id: string;
            player_code: string | null;
            /** Format: date-time */
            scheduled_at: string;
            target_name: string;
        };
        /** @enum {string} */
        PartyHiddenReason: "MANUAL" | "IDLE";
        PartyHistoryItem: {
            /** Format: date-time */
            joined_at: string;
            kind: components["schemas"]["PartyKind"];
            /** Format: int64 */
            member_count: number;
            /** Format: uuid */
            party_id: string;
            role: components["schemas"]["PartyMemberRole"];
            title: string;
            type: components["schemas"]["PartyType"];
        };
        PartyHistoryList: {
            items: components["schemas"]["PartyHistoryItem"][];
            next_cursor: string | null;
            /** Format: int64 */
            total: number;
        };
        /** @enum {string} */
        PartyIdleStage: "WARNED" | "FINAL_WARNED";
        PartyIdleWarningEvent: {
            data: components["schemas"]["EventsPartyIdleWarning"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "party.idle_warning";
        };
        PartyJoinRequest: {
            /** Format: uuid */
            character_id: string;
            password?: string;
            /** Format: uuid */
            slot_id?: string | null;
        };
        /** @enum {string} */
        PartyKind: "STANDARD" | "QUICK";
        PartyLeaderResponse: {
            /** Format: uuid */
            id: string;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            player_code: string | null;
        };
        PartyLobbyFilters: {
            /**
             * Format: int32
             * @description 必須是存在的職業。只列出有空位接受這個職業的隊伍。
             */
            job_class_id?: number | null;
            kind?: components["schemas"]["PartyKind"] | null;
            /**
             * Format: int32
             * @description 只列出有空位接受這個等級的隊伍。
             */
            level?: number | null;
            status?: components["schemas"]["PartyStatus"] | null;
            /** @description 依目標名稱完全比對。伺服器去掉前後空白後計算長度，不能含 NUL；只有空白時視為沒有篩選目標。 */
            target?: string | null;
            time_scope?: components["schemas"]["PartyTimeScope"] | null;
            type?: components["schemas"]["PartyType"] | null;
        };
        PartyMemberCharacterResponse: {
            /** Format: uuid */
            id: string;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            player_code: string | null;
        };
        PartyMemberJoinedEvent: {
            data: components["schemas"]["EventsPartyMemberJoined"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "party.member_joined";
        };
        PartyMemberLeftEvent: {
            data: components["schemas"]["EventsPartyMemberLeft"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "party.member_left";
        };
        /** @enum {string} */
        PartyMemberRole: "LEADER" | "MEMBER";
        PartyMyApplicationResponse: {
            /** Format: uuid */
            character_id: string;
            /** Format: date-time */
            created_at: string;
            /** Format: date-time */
            decided_at: string | null;
            /** Format: uuid */
            id: string;
            party: components["schemas"]["PartySummaryResponse"];
            /** Format: uuid */
            party_id: string;
            /** Format: uuid */
            preferred_slot_id: string | null;
            status: components["schemas"]["PartyApplicationStatus"];
        };
        PartyPendingApplicationResponse: {
            character: components["schemas"]["PartyMemberCharacterResponse"];
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            preferred_slot_id: string | null;
        };
        PartyPreviewMember: {
            is_leader: boolean;
            /** Format: int32 */
            job_class_id: number;
            /** Format: int32 */
            level: number;
            name: string;
            player_code: string | null;
            /** Format: int32 */
            slot_order: number;
        };
        PartyPublicPreview: {
            members: components["schemas"]["PartyPreviewMember"][];
            vacancies: components["schemas"]["PartyVacancy"][];
            /** Format: int64 */
            vacancy_count: number;
        };
        PartyQuickJoinResult: {
            /** Format: uuid */
            party_id: string;
            /** Format: uuid */
            slot_id: string;
        };
        PartyReplacePartyRequest: {
            base_slots: components["schemas"]["PartySlotBaseRequest"][];
            removed_member_ids?: string[];
            /** Format: int64 */
            revision: number;
            slots: components["schemas"]["PartySlotReplacementRequest"][];
        };
        /** @enum {string} */
        PartyReviewAction: "accept" | "reject";
        PartyReviewRequest: {
            action: components["schemas"]["PartyReviewAction"];
        };
        /** @enum {string} */
        PartyScope: "PUBLIC" | "GUILD";
        PartySlotBaseRequest: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            member_id?: string | null;
        };
        PartySlotEditRequest: {
            /** Format: uuid */
            character_id?: string;
            is_open?: boolean;
            is_required?: boolean | null;
            /** @description 可入席的職業，角色符合其中任一個即可；只比對職業 ID 完全相同，不依轉職線（例如只列主教時，祭司不符合）。空陣列代表不限職業。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。去除重複後計算數量；只有一般隊伍會檢查，快速隊伍會忽略並清除。 */
            job_class_ids?: number[] | null;
            /**
             * Format: int32
             * @description 角色等級小於或等於這個值才能入席（含邊界）；null 代表不限上限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。只有一般隊伍會檢查，且不能低於最低等級。
             */
            max_level?: number | null;
            /**
             * Format: int32
             * @description 角色等級大於或等於這個值才能入席（含邊界）；null 代表不限下限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。只有一般隊伍會檢查，且不能高於最高等級。
             */
            min_level?: number | null;
            /** @description 席位備註，所有隊伍種類都檢查字數。 */
            note?: string | null;
            /** @description 手動佔位名稱，不去掉空白；不能與 character_id 同時給。 */
            placeholder_label?: string | null;
        };
        PartySlotMemberResponse: {
            character: components["schemas"]["PartyMemberCharacterResponse"] | null;
            /** Format: date-time */
            joined_at: string;
            /** Format: uuid */
            member_id: string;
            placeholder_label: string | null;
            role: components["schemas"]["PartyMemberRole"];
        };
        PartySlotReplacementRequest: {
            /** Format: uuid */
            character_id?: string;
            /** Format: uuid */
            id?: string | null;
            is_open?: boolean;
            is_required?: boolean | null;
            /** @description 可入席的職業，角色符合其中任一個即可；只比對職業 ID 完全相同，不依轉職線（例如只列主教時，祭司不符合）。空陣列代表不限職業。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。去除重複後計算數量；只有一般隊伍會檢查，快速隊伍會忽略並清除。 */
            job_class_ids?: number[] | null;
            /**
             * Format: int32
             * @description 角色等級小於或等於這個值才能入席（含邊界）；null 代表不限上限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。只有一般隊伍會檢查，且不能低於最低等級。
             */
            max_level?: number | null;
            /** Format: uuid */
            member_id?: string | null;
            /**
             * Format: int32
             * @description 角色等級大於或等於這個值才能入席（含邊界）；null 代表不限下限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。只有一般隊伍會檢查，且不能高於最高等級。
             */
            min_level?: number | null;
            /** @description 席位備註，所有隊伍種類都檢查字數。 */
            note?: string | null;
            /** @description 手動佔位名稱，不去掉空白；不能與 character_id 同時給。 */
            placeholder_label?: string | null;
        };
        PartySlotRequest: {
            /** Format: uuid */
            character_id?: string | null;
            is_open?: boolean | null;
            is_required?: boolean;
            /** @description 可入席的職業，角色符合其中任一個即可；只比對職業 ID 完全相同，不依轉職線（例如只列主教時，祭司不符合）。空陣列代表不限職業。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。去除重複後計算數量；只有一般隊伍會檢查，快速隊伍會忽略並清除。 */
            job_class_ids?: number[];
            /**
             * Format: int32
             * @description 角色等級小於或等於這個值才能入席（含邊界）；null 代表不限上限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。只有一般隊伍會檢查，且不能低於最低等級。
             */
            max_level?: number | null;
            /**
             * Format: int32
             * @description 角色等級大於或等於這個值才能入席（含邊界）；null 代表不限下限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。只有一般隊伍會檢查，且不能高於最高等級。
             */
            min_level?: number | null;
            /** @description 席位備註，所有隊伍種類都檢查字數。 */
            note?: string;
        };
        PartySlotResponse: {
            /** Format: uuid */
            id: string;
            is_open: boolean;
            is_required: boolean;
            /** @description 可入席的職業，角色符合其中任一個即可；只比對職業 ID 完全相同，不依轉職線（例如只列主教時，祭司不符合）。空陣列代表不限職業。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。 */
            job_class_ids: number[];
            /**
             * Format: int32
             * @description 角色等級小於或等於這個值才能入席（含邊界）；null 代表不限上限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。
             */
            max_level: number | null;
            member: components["schemas"]["PartySlotMemberResponse"] | null;
            /**
             * Format: int32
             * @description 角色等級大於或等於這個值才能入席（含邊界）；null 代表不限下限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。
             */
            min_level: number | null;
            note: string;
            /** Format: int32 */
            slot_order: number;
        };
        PartySlotSummary: {
            /** Format: uuid */
            id: string;
            is_open: boolean;
            is_required: boolean;
            /** @description 可入席的職業，角色符合其中任一個即可；只比對職業 ID 完全相同，不依轉職線（例如只列主教時，祭司不符合）。空陣列代表不限職業。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。 */
            job_class_ids: number[];
            /**
             * Format: int32
             * @description 角色等級小於或等於這個值才能入席（含邊界）；null 代表不限上限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。
             */
            max_level: number | null;
            /**
             * Format: int32
             * @description 角色等級大於或等於這個值才能入席（含邊界）；null 代表不限下限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。
             */
            min_level: number | null;
            note: string;
            occupied: boolean;
            /** Format: int32 */
            slot_order: number;
        };
        /** @enum {string} */
        PartyStatus: "RECRUITING" | "ACTIVE" | "HIDDEN" | "CLOSED";
        PartyStatusChangedEvent: {
            data: components["schemas"]["EventsPartyStatusChanged"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "party.status_changed";
        };
        PartySummaryResponse: {
            /** Format: date-time */
            active_until: string;
            allow_unlinked: boolean;
            channel: string | null;
            /** Format: date-time */
            created_at: string;
            /** Format: uuid */
            guild_id?: string | null;
            /** Format: uuid */
            id: string;
            kind: components["schemas"]["PartyKind"];
            leader: components["schemas"]["PartyLeaderResponse"] | null;
            /** Format: int64 */
            member_count: number;
            note?: string | null;
            preview?: components["schemas"]["PartyPublicPreview"] | null;
            requires_approval: boolean;
            requires_password: boolean;
            /** Format: int64 */
            revision: number;
            /** Format: date-time */
            scheduled_at: string | null;
            scope: components["schemas"]["PartyScope"];
            /** Format: int64 */
            slot_count: number;
            slots?: components["schemas"]["PartySlotSummary"][];
            status: components["schemas"]["PartyStatus"];
            target_name: string;
            timing: components["schemas"]["PartyTiming"];
            title: string;
            type: components["schemas"]["PartyType"];
        };
        PartyTargetResponse: {
            custom_name: string | null;
            /** Format: int32 */
            map_id: number | null;
            name: string;
            /** Format: uuid */
            raid_target_id: string | null;
        };
        /** @enum {string} */
        PartyTimeScope: "now";
        /** @enum {string} */
        PartyTiming: "IMMEDIATE" | "SCHEDULED";
        /** @enum {string} */
        PartyType: "BOSS" | "GROUP" | "TRAINING";
        PartyUpdatePartyRequest: {
            /** Format: date-time */
            active_until?: string;
            allow_unlinked?: boolean;
            channel?: string | null;
            hidden?: boolean;
            note?: string | null;
            /** @description requires_password 為 true 時必須為 1 至 20 字，否則必須是空字串。 */
            password?: string | null;
            requires_approval?: boolean;
            requires_password?: boolean;
            /** Format: date-time */
            scheduled_at?: string | null;
            /** @description 自訂目標名稱，以原始輸入計算字數，去掉前後空白後不能是空的；只在類型為 BOSS 或 GROUP 時使用，並與 target_raid_id 二擇一，TRAINING 必須為 null。 */
            target_custom_name?: string | null;
            /** Format: int32 */
            target_map_id?: number | null;
            /** Format: uuid */
            target_raid_id?: string | null;
            /** @description 標題，以原始輸入計算字數，去掉前後空白後不能是空的。 */
            title?: string;
            type?: components["schemas"]["PartyType"];
        };
        PartyUpdatedEvent: {
            data: components["schemas"]["EventsPartyUpdated"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "party.updated";
        };
        PartyVacancy: {
            is_required: boolean;
            /** @description 可入席的職業，角色符合其中任一個即可；只比對職業 ID 完全相同，不依轉職線（例如只列主教時，祭司不符合）。空陣列代表不限職業。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。 */
            job_class_ids: number[];
            /**
             * Format: int32
             * @description 角色等級小於或等於這個值才能入席（含邊界）；null 代表不限上限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。
             */
            max_level: number | null;
            /**
             * Format: int32
             * @description 角色等級大於或等於這個值才能入席（含邊界）；null 代表不限下限。只在申請、加入或換到其他席位時檢查；隊長席位與隊長放入自己的角色不受此限。
             */
            min_level: number | null;
            /** Format: int32 */
            slot_order: number;
        };
        PartyVerifyPasswordRequest: {
            password: string;
        };
        PartyViewerResponse: {
            has_pending_application: boolean;
            is_manager: boolean;
            is_member: boolean;
            is_visitor: boolean;
        };
        PartyVisitRequest: {
            /** Format: uuid */
            character_id: string;
            password?: string;
        };
        Problem: {
            code: components["schemas"]["ErrorCode"];
            detail: string;
            errors?: components["schemas"]["HttpxProblemField"][];
            request_id?: string;
            /** Format: int64 */
            status: number;
            title: string;
            type: string;
        };
        RealtimeAckFrame: {
            data?: unknown;
            op: string;
            ref?: string;
        };
        RealtimeChatSendAck: components["schemas"]["RealtimeAckFrame"] & {
            data?: components["schemas"]["MessagingMessageAck"];
        };
        RealtimeChatSendOp: components["schemas"]["RealtimeClientFrame"] & components["schemas"]["MessagingSendChatRequest"] & {
            /** @constant */
            op: "chat.send";
        } & {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            op: "chat.send";
        };
        RealtimeClientFrame: {
            op?: string;
            ref?: string;
            room?: string;
        };
        RealtimeClientOp: components["schemas"]["RealtimeChatSendOp"] | components["schemas"]["RealtimeSubscribeOp"] | components["schemas"]["RealtimeUnsubscribeOp"];
        RealtimeErrorFrame: {
            code: components["schemas"]["ErrorCode"];
            message: string;
            op: string;
            ref?: string;
            /** Format: int64 */
            retry_after?: number;
        };
        RealtimeEvent: components["schemas"]["CharacterUpdatedEvent"] | components["schemas"]["ChatMessageCreatedEvent"] | components["schemas"]["DirectRoomChangedEvent"] | components["schemas"]["GuildAnnouncementCreatedEvent"] | components["schemas"]["GuildAnnouncementDeletedEvent"] | components["schemas"]["GuildAnnouncementUpdatedEvent"] | components["schemas"]["GuildCreatedEvent"] | components["schemas"]["GuildDisbandedEvent"] | components["schemas"]["GuildJoinRequestCreatedEvent"] | components["schemas"]["GuildJoinRequestReviewedEvent"] | components["schemas"]["GuildMatchAssignedEvent"] | components["schemas"]["GuildMatchCompletedEvent"] | components["schemas"]["GuildMemberJoinedEvent"] | components["schemas"]["GuildMemberLeftEvent"] | components["schemas"]["GuildMemberRoleChangedEvent"] | components["schemas"]["GuildUpdatedEvent"] | components["schemas"]["NotificationCreatedEvent"] | components["schemas"]["PartiesChangedEvent"] | components["schemas"]["PartyApplicationCancelledEvent"] | components["schemas"]["PartyApplicationCreatedEvent"] | components["schemas"]["PartyClosedEvent"] | components["schemas"]["PartyIdleWarningEvent"] | components["schemas"]["PartyMemberJoinedEvent"] | components["schemas"]["PartyMemberLeftEvent"] | components["schemas"]["PartyStatusChangedEvent"] | components["schemas"]["PartyUpdatedEvent"] | components["schemas"]["SubscriptionRevokedEvent"] | components["schemas"]["SystemAnnouncementsChangedEvent"] | components["schemas"]["SystemNoticeUpdatedEvent"] | components["schemas"]["SystemOnlineCharactersChangedEvent"] | components["schemas"]["SystemOnlineCountEvent"] | components["schemas"]["SystemResyncEvent"];
        RealtimeSubscribeOp: components["schemas"]["RealtimeClientFrame"] & {
            /** @constant */
            op: "subscribe";
        } & {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            op: "subscribe";
        };
        RealtimeSubscriptionRevoked: {
            room?: string;
            room_prefixes?: string[];
            rooms?: string[];
        };
        RealtimeUnsubscribeOp: components["schemas"]["RealtimeClientFrame"] & {
            /** @constant */
            op: "unsubscribe";
        } & {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            op: "unsubscribe";
        };
        StatsOnlineCountResponse: {
            /** Format: int64 */
            online_count: number;
        };
        StatsSummaryResponse: {
            /** Format: int64 */
            total_users: number;
        };
        SubscriptionRevokedEvent: {
            data: components["schemas"]["RealtimeSubscriptionRevoked"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "subscription.revoked";
        };
        SystemAnnouncementsChangedEvent: {
            data: components["schemas"]["EventsSystemAnnouncementsChanged"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "system.announcements.changed";
        };
        SystemNoticeUpdatedEvent: {
            data: components["schemas"]["EventsSystemNoticeUpdated"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "system.notice.updated";
        };
        SystemOnlineCharactersChangedEvent: {
            data: components["schemas"]["EventsSystemOnlineCharactersChanged"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "system.online_characters_changed";
        };
        SystemOnlineCountEvent: {
            data: components["schemas"]["EventsSystemOnlineCount"];
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "system.online_count";
        };
        SystemResyncEvent: {
            data: Record<string, never>;
            id: string;
            room: string;
            /** Format: date-time */
            ts: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "system.resync";
        };
    };
    responses: {
        /** @description 暫時無法服務 */
        IdempotentServiceUnavailable: {
            headers: {
                "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                "Retry-After": components["headers"]["RetryAfter"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description 請求過於頻繁 */
        IdempotentTooManyRequests: {
            headers: {
                "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                "Retry-After": components["headers"]["RetryAfter"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description 暫時無法服務 */
        ServiceUnavailable: {
            headers: {
                "Retry-After": components["headers"]["RetryAfter"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description 請求過於頻繁 */
        TooManyRequests: {
            headers: {
                "Retry-After": components["headers"]["RetryAfter"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
    };
    parameters: {
        /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
        IdempotencyKey: string;
    };
    requestBodies: never;
    headers: {
        /** @description 這是同一個 Idempotency-Key 先前請求的結果重放。交易已完成的請求不論成功或錯誤都會重放，只還原狀態碼與內容，不含 Set-Cookie 與其他標頭。 */
        IdempotentReplayed: "true";
        /** @description 建議等待的秒數，伺服器能估計等待時間時才附上。 */
        RetryAfter: number;
        /** @description session 已換發或清除，前端要重建 WebSocket 連線。冪等重放的回應不帶。 */
        SessionChanged: "changed";
    };
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    partyRecentActivity: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagePartySummaryResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationListAdminAnnouncements: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageModerationAdminAnnouncement"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationCreateAnnouncement: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ModerationCreateAnnouncementRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAdminAnnouncement"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationClearAnnouncements: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationGetPrimaryAnnouncement: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAdminAnnouncement"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationPutPrimary: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ModerationPutAnnouncementRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAdminAnnouncement"];
                };
            };
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAdminAnnouncement"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationDeleteAnnouncement: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                announcementId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationUpdateAnnouncement: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                announcementId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ModerationUpdateAnnouncementRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAdminAnnouncement"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationListBans: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
                discord_id?: string;
                account_id?: string;
                status?: components["schemas"]["IdentityBanStatus"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageIdentityBan"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationBan: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ModerationBanRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityBan"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationUnban: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                banId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationListAdminBugReports: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
                status?: components["schemas"]["ModerationBugReportStatus"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageModerationAdminBugReport"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationGetAdminBugReport: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                reportId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAdminBugReport"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationUpdateBugReport: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                reportId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ModerationUpdateBugReportRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationBugReport"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationListAdminGuilds: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
                q?: string;
                is_active?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageGuildAdminSummary"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationForceDisband: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationGetAdminNotice: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAdminNotice"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationReplaceNotice: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ModerationPutNoticeRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAdminNotice"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationClearNotice: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationListAdminParties: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
                guild_id?: string;
                status?: components["schemas"]["PartyStatus"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagePartyAdminSummary"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationForceClose: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationGetAdminStats: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAdminStatsResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationListAnnouncements: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageModerationAnnouncement"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationGetLatestAnnouncement: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationAnnouncement"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityDiscordAuthorize: {
        parameters: {
            query: {
                intent: components["schemas"]["IdentityDiscordIntent"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityDiscordAuthorizeResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityDiscordCallback: {
        parameters: {
            query: {
                code: string;
                state: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "X-Oneshort-Session": components["headers"]["SessionChanged"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityDiscordLoginResponse"];
                };
            };
            /** @description 已受理，等待確認 */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityDiscordLoginResponse"];
                };
            };
            /** @description 拒絕請求。只有封禁導致原訪客身分結束時，才清除 session 和升級授權 cookie 並帶 X-Oneshort-Session: changed。 */
            403: {
                headers: {
                    "X-Oneshort-Session": components["headers"]["SessionChanged"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityDiscordUpgrade: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityDiscordUpgradeRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "X-Oneshort-Session": components["headers"]["SessionChanged"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityDiscordLoginResponse"];
                };
            };
            /** @description 拒絕請求。只有封禁導致原訪客身分結束時，才清除 session 和升級授權 cookie 並帶 X-Oneshort-Session: changed。 */
            403: {
                headers: {
                    "X-Oneshort-Session": components["headers"]["SessionChanged"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityLogout: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "X-Oneshort-Session": components["headers"]["SessionChanged"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityQuickLogin: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityQuickLoginRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "X-Oneshort-Session": components["headers"]["SessionChanged"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityQuickLoginResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityQuickLoginStatus: {
        parameters: {
            query: {
                account_name: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityQuickLoginStatusResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationListBugReports: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageModerationBugReport"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationSubmitBugReport: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ModerationSubmitBugReportRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationBugReport"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    catalogListJobClasses: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ListCatalogJobClassItem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    catalogListMaps: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ListCatalogMapItem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    catalogListRaidTargets: {
        parameters: {
            query?: {
                kind?: components["schemas"]["CatalogRaidTargetKind"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ListCatalogRaidTargetItem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityCharacterAvatar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                characterId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/gif": string;
                    "image/jpeg": string;
                    "image/png": string;
                    "image/webp": string;
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityCreateDevSession: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityDevSessionRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "X-Oneshort-Session": components["headers"]["SessionChanged"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityDevSessionResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityCreateGuest: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityCreateGuestRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "X-Oneshort-Session": components["headers"]["SessionChanged"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityGuestSessionResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildListGuilds: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
                q?: string;
                join_mode?: components["schemas"]["GuildJoinMode"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageGuildSummaryResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildCreateGuild: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildCreateGuildRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildDetailResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildGetGuild: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildDetailResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildDisbandGuild: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildUpdateGuild: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildUpdateGuildRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildDetailResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildListAnnouncements: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageGuildAnnouncementResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildCreateAnnouncement: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildCreateAnnouncementRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildAnnouncementResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildDeleteAnnouncement: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
                announcementId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildUpdateAnnouncement: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
                announcementId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildUpdateAnnouncementRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildAnnouncementResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildListBossConfigs: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildBossConfigList"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildReplaceBossConfigs: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildReplaceBossConfigsRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildBossConfigList"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildGetGuildIcon: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/gif": string;
                    "image/jpeg": string;
                    "image/png": string;
                    "image/webp": string;
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildListJoinRequests: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageGuildPendingRequestItem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildJoinGuild: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildJoinGuildRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildJoinGuildResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildReviewJoinRequest: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
                requestId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildReviewJoinRequest"];
            };
        };
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildTransferLeadership: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildTransferLeadershipRequest"];
            };
        };
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildListMatchCandidates: {
        parameters: {
            query?: {
                boss_id?: string;
            };
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildMatchCandidatesResult"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildListMatchRuns: {
        parameters: {
            query?: {
                status?: components["schemas"]["GuildMatchStatus"];
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageGuildMatchHistoryItem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildRunMatch: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildRunMatchRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildMatchResult"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildGetCurrentDraft: {
        parameters: {
            query?: {
                cycle?: string;
            };
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildMatchResult"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildGenerateRun: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
                runId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildGenerateRunRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildMatchResult"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildGetCalendar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagePartyGuildScheduleItem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildGetMyPreferences: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildMyPreferencesResult"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildReplaceMyPreferences: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildReplacePreferencesRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GuildMyPreferencesResult"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildListGuildMembers: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageGuildMemberResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildLeaveGuild: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildKickGuildMember: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
                accountId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildChangeGuildRole: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                guildId: string;
                accountId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GuildChangeGuildRoleRequest"];
            };
        };
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingListGuildMessages: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path: {
                guildId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageMessagingGuildMessage"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingListLobbyMessages: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageEventsChatMessageCreated"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityGetMe: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityMeResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyListMyApplications: {
        parameters: {
            query?: {
                party_id?: string;
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagePartyMyApplicationResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityListCharacters: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityCharacterList"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityCreateCharacter: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityCreateCharacterRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityCharacterResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityDeleteCharacter: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                characterId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityUpdateCharacter: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                characterId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityUpdateCharacterRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityCharacterResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingListDirect: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageMessagingDirectCard"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingOpenDirect: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MessagingOpenDirectRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessagingDirectCard"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingLeaveDirect: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                roomId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingDirectHistory: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path: {
                roomId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageEventsChatMessageCreated"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingMarkDirectRead: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                roomId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MessagingReadDirectRequest"];
            };
        };
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    guildListMyGuilds: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageGuildMyGuildItem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityLinkDiscord: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityLinkDiscordRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityLinkDiscordResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityUnlinkDiscord: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingListNotifications: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageMessagingNotificationItem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingDeleteReadNotifications: {
        parameters: {
            query: {
                status: components["schemas"]["MessagingDeleteStatus"];
            };
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingMarkAllNotificationsRead: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MessagingMarkReadRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessagingMarkAllReadResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingCountUnreadNotifications: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessagingUnreadCountResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingDeleteNotification: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                notificationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingMarkNotificationRead: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                notificationId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MessagingMarkReadRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessagingNotificationItem"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyPartyHistory: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartyHistoryList"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identityUpdatePIN: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityUpdatePINRequest"];
            };
        };
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "X-Oneshort-Session": components["headers"]["SessionChanged"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    identitySwitchSessionCharacter: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityUpdateSessionRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentityUpdateSessionResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    moderationGetNotice: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ModerationNotice"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyListParties: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
                mine?: boolean;
                guild_id?: string;
                status?: components["schemas"]["PartyStatus"];
                kind?: components["schemas"]["PartyKind"];
                type?: components["schemas"]["PartyType"];
                time_scope?: components["schemas"]["PartyTimeScope"];
                target?: string;
                job_class_id?: number;
                level?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagePartySummaryResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyCreateParty: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartyCreatePartyRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartyDetailResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyQuickJoin: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartyLobbyFilters"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartyQuickJoinResult"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyGetParty: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartyDetailResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyReplaceParty: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartyReplacePartyRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartyDetailResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyCloseParty: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyUpdateParty: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartyUpdatePartyRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartyDetailResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyListApplications: {
        parameters: {
            query?: {
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagePartyPendingApplicationResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyApply: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartyApplyRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartyApplicationResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyCancelApplication: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
                applicationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyReviewApplication: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
                applicationId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartyReviewRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartyApplicationResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyConfirmLiveness: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyJoinParty: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartyJoinRequest"];
            };
        };
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyLeaveParty: {
        parameters: {
            query?: {
                character_id?: string;
                all?: boolean;
            };
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyKickMember: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
                memberId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    messagingListPartyMessages: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageEventsChatMessageCreated"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyVerifyPassword: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartyVerifyPasswordRequest"];
            };
        };
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyAddSlot: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartySlotEditRequest"];
            };
        };
        responses: {
            /** @description 已建立 */
            201: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartySlotResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyDeleteSlot: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
                slotId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyUpdateSlot: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
                slotId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartySlotEditRequest"];
            };
        };
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PartySlotResponse"];
                };
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyEnterQuickParty: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartyVisitRequest"];
            };
        };
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    partyLeaveVisit: {
        parameters: {
            query?: never;
            header?: {
                /** @description 有 session 時才生效。同一個帳號以同一個鍵重送相同請求，24 小時內回傳第一次的結果，不重複執行。鍵用於不同請求回 409 IDEMPOTENCY_KEY_MISMATCH，第一次的請求還在處理回 409 REQUEST_IN_PROGRESS。 */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKey"];
            };
            path: {
                partyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功，無內容 */
            204: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["IdempotentTooManyRequests"];
            503: components["responses"]["IdempotentServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    "Idempotent-Replayed": components["headers"]["IdempotentReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    statsGetOnline: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StatsOnlineCountResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    statsOnlineCharacters: {
        parameters: {
            query?: {
                name?: string;
                job_class_id?: number;
                min_level?: number;
                max_level?: number;
                limit?: number;
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageIdentityOnlineCharacter"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    statsSummary: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 成功 */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StatsSummaryResponse"];
                };
            };
            429: components["responses"]["TooManyRequests"];
            503: components["responses"]["ServiceUnavailable"];
            /** @description 錯誤 */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
}
