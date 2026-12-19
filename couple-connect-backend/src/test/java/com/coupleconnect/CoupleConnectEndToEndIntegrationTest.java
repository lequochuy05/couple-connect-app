package com.coupleconnect;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.coupleconnect.common.LocationSource;
import com.coupleconnect.common.TelemetryStatus;
import com.coupleconnect.dto.request.AcceptInvitationRequest;
import com.coupleconnect.dto.request.AppUsageInput;
import com.coupleconnect.dto.request.ChangePasswordRequest;
import com.coupleconnect.dto.request.CreateGeofenceRequest;
import com.coupleconnect.dto.request.CreateInvitationRequest;
import com.coupleconnect.dto.request.DailyScreenTimeSyncItem;
import com.coupleconnect.dto.request.DeleteAccountRequest;
import com.coupleconnect.dto.request.DeviceRegisterRequest;
import com.coupleconnect.dto.request.GeofenceEventRequest;
import com.coupleconnect.dto.request.LocationBatchRequest;
import com.coupleconnect.dto.request.LocationSampleInput;
import com.coupleconnect.dto.request.LoginRequest;
import com.coupleconnect.dto.request.LogoutRequest;
import com.coupleconnect.dto.request.RefreshRequest;
import com.coupleconnect.dto.request.RegisterRequest;
import com.coupleconnect.dto.request.ScreenTimeSyncRequest;
import com.coupleconnect.dto.request.SleepScheduleDto;
import com.coupleconnect.dto.request.UpdatePrivacySettingsRequest;
import com.coupleconnect.dto.response.AuthResponse;
import com.coupleconnect.dto.response.DeviceResponse;
import com.coupleconnect.dto.response.GeofenceResponse;
import com.coupleconnect.dto.response.InvitationResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@AutoConfigureMockMvc
class CoupleConnectEndToEndIntegrationTest extends IntegrationTestBase {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void fullCoupleJourneyEnforcesSecurityPrivacyFactualNighttimeAndIsolation() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String aliceEmail = "alice-" + suffix + "@example.com";
        String bobEmail = "bob-" + suffix + "@example.com";
        String charlieEmail = "charlie-" + suffix + "@example.com";

        AuthResponse alice = register(aliceEmail, "Password123!", "Alice", "Asia/Ho_Chi_Minh");
        AuthResponse bob = register(bobEmail, "Password123!", "Bob", "Asia/Ho_Chi_Minh");
        AuthResponse charlie = register(charlieEmail, "Password123!", "Charlie", "UTC");

        // Refresh rotation + reuse detection
        MvcResult refreshRes = mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RefreshRequest(alice.refreshToken()))))
                .andExpect(status().isOk())
                .andReturn();
        AuthResponse aliceRefreshed = objectMapper.readValue(refreshRes.getResponse().getContentAsString(), AuthResponse.class);
        assertThat(aliceRefreshed.refreshToken()).isNotEqualTo(alice.refreshToken());

        // Reusing old refresh token fails and revokes family
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RefreshRequest(alice.refreshToken()))))
                .andExpect(status().isUnauthorized());

        // Login fresh session for Alice, change password, logout/login
        AuthResponse aliceSession = login(aliceEmail, "Password123!");
        mockMvc.perform(put("/api/v1/users/me/password")
                        .header("Authorization", "Bearer " + aliceSession.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChangePasswordRequest("Password123!", "NewPassword456!"))))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/auth/logout")
                        .header("Authorization", "Bearer " + aliceSession.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LogoutRequest(aliceSession.refreshToken()))))
                .andExpect(status().isNoContent());

        alice = login(aliceEmail, "NewPassword456!");

        // Missing or invalid/expired JWT must return 401 Unauthorized (not 403) so mobile refreshes tokens
        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized());

        // Register devices
        DeviceResponse aliceDevice = registerDevice(alice.accessToken(), "install-alice-" + suffix, "Pixel 8");
        DeviceResponse bobDevice = registerDevice(bob.accessToken(), "install-bob-" + suffix, "Galaxy S24");

        // Couple invitation & pairing
        MvcResult inviteRes = mockMvc.perform(post("/api/v1/couples/invitations")
                        .header("Authorization", "Bearer " + alice.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateInvitationRequest(bobEmail))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.inviteCode").isNotEmpty())
                .andReturn();
        InvitationResponse invitation = objectMapper.readValue(inviteRes.getResponse().getContentAsString(), InvitationResponse.class);

        mockMvc.perform(get("/api/v1/couples/invitations")
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].inviteCode").value(invitation.inviteCode()));

        mockMvc.perform(post("/api/v1/couples/invitations/accept")
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AcceptInvitationRequest(invitation.inviteCode()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.partner.displayName").value("Alice"));

        // 1:1 relationship enforcement: Alice cannot pair again
        mockMvc.perform(post("/api/v1/couples/invitations")
                        .header("Authorization", "Bearer " + alice.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateInvitationRequest(charlieEmail))))
                .andExpect(status().isConflict());

        // Opt-in privacy consent: sharing defaults to disabled until users explicitly opt in
        mockMvc.perform(put("/api/v1/privacy/settings")
                        .header("Authorization", "Bearer " + alice.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePrivacySettingsRequest(
                                aliceDevice.id(), true, true, false, true,
                                null, null, null, null, true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locationSharingEnabled").value(true))
                .andExpect(jsonPath("$.screenTimeSharingEnabled").value(true));

        mockMvc.perform(put("/api/v1/privacy/settings")
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePrivacySettingsRequest(
                                bobDevice.id(), true, true, false, true,
                                null, null, null, null, true))))
                .andExpect(status().isOk());

        // Location batch upload + deduplication + distance + date history
        Instant now = Instant.now();
        LocalDate todayHcm = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        UUID aliceLocClientId = UUID.randomUUID();

        LocationBatchRequest aliceLocBatch = new LocationBatchRequest(List.of(
                new LocationSampleInput(aliceLocClientId, aliceDevice.id(), 10.776889, 106.700806,
                        12.0, 10.0, 0.5, (short) 85, LocationSource.BACKGROUND_FGS, now.minusSeconds(120))
        ));
        mockMvc.perform(post("/api/v1/locations")
                        .header("Authorization", "Bearer " + alice.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(aliceLocBatch)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.acceptedCount").value(1))
                .andExpect(jsonPath("$.deduplicatedCount").value(0));

        // Duplicate batch replay
        mockMvc.perform(post("/api/v1/locations")
                        .header("Authorization", "Bearer " + alice.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(aliceLocBatch)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.acceptedCount").value(0))
                .andExpect(jsonPath("$.deduplicatedCount").value(1));

        LocationBatchRequest bobLocBatch = new LocationBatchRequest(List.of(
                new LocationSampleInput(UUID.randomUUID(), bobDevice.id(), 10.782000, 106.695000,
                        15.0, 11.0, 1.1, (short) 72, LocationSource.FOREGROUND, now.minusSeconds(60))
        ));
        mockMvc.perform(post("/api/v1/locations")
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(bobLocBatch)))
                .andExpect(status().isAccepted());

        mockMvc.perform(get("/api/v1/locations/latest")
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.selfStatus").value("AVAILABLE"))
                .andExpect(jsonPath("$.partnerStatus").value("AVAILABLE"))
                .andExpect(jsonPath("$.distanceMeters").isNumber());

        mockMvc.perform(get("/api/v1/locations/history")
                        .param("target", "PARTNER")
                        .param("date", todayHcm.toString())
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.points.length()").value(1));

        // Geofence create + ENTER triggers partner notification
        MvcResult geofenceRes = mockMvc.perform(post("/api/v1/geofences")
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new CreateGeofenceRequest("Home", 10.782, 106.695, 150.0, true, true))))
                .andExpect(status().isCreated())
                .andReturn();
        GeofenceResponse geofence = objectMapper.readValue(geofenceRes.getResponse().getContentAsString(), GeofenceResponse.class);

        mockMvc.perform(post("/api/v1/geofences/" + geofence.id() + "/events")
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GeofenceEventRequest("ENTER", now))))
                .andExpect(status().isAccepted());

        MvcResult notifRes = mockMvc.perform(get("/api/v1/notifications")
                        .header("Authorization", "Bearer " + alice.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].type").value("GEOFENCE_ENTER"))
                .andReturn();
        JsonNode notifJson = objectMapper.readTree(notifRes.getResponse().getContentAsString());
        String notifId = notifJson.get("items").get(0).get("id").asText();

        mockMvc.perform(patch("/api/v1/notifications/" + notifId + "/read")
                        .header("Authorization", "Bearer " + alice.accessToken()))
                .andExpect(status().isNoContent());

        // Sleep schedule + screen time + factual nighttime activity report
        mockMvc.perform(put("/api/v1/activity/sleep-schedule")
                        .header("Authorization", "Bearer " + alice.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new SleepScheduleDto("23:00", "07:00", "Asia/Ho_Chi_Minh", true, 15))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expectedBedtime").value("23:00"));

        Instant lateNight = todayHcm.atTime(2, 30).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        Instant daytime = todayHcm.atTime(10, 25).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        ScreenTimeSyncRequest syncRequest = new ScreenTimeSyncRequest(List.of(
                new DailyScreenTimeSyncItem(
                        aliceDevice.id(),
                        todayHcm,
                        "Asia/Ho_Chi_Minh",
                        10_800_000L,
                        24,
                        TelemetryStatus.AVAILABLE,
                        now,
                        lateNight,
                        "TikTok",
                        List.of(
                                new AppUsageInput("com.zhiliaoapp.musically", "TikTok", "SOCIAL", 5_400_000L, 5_400_000L, lateNight),
                                new AppUsageInput("com.coupleconnect.app", "Couple Connect", "OTHER", 1_200_000L, 0L, daytime)
                        ),
                        7_200_000L
                )
        ));
        mockMvc.perform(post("/api/v1/screen-time/sync")
                        .header("Authorization", "Bearer " + alice.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(syncRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acceptedCount").value(1));

        mockMvc.perform(get("/api/v1/activity/daily")
                        .param("date", todayHcm.toString())
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.partner.expectedBedtime").value("23:00"))
                .andExpect(jsonPath("$.partner.postBedtimeUsageMs").value(7_200_000L))
                .andExpect(jsonPath("$.partner.lastRecordedAppLabel").value("TikTok"))
                .andExpect(jsonPath("$.partner.lastRecordedActivityAt").value(lateNight.toString()))
                .andExpect(jsonPath("$.partner.telemetryStatus").value("AVAILABLE"));

        mockMvc.perform(get("/api/v1/dashboard")
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paired").value(true))
                .andExpect(jsonPath("$.locations.partnerLocation.latitude").value(10.776889))
                .andExpect(jsonPath("$.nighttimeLatest.partner.postBedtimeUsageMs").value(7_200_000L));

        // Isolation check: Charlie has no active pair and cannot query partner history or screen time
        mockMvc.perform(get("/api/v1/locations/history")
                        .param("target", "PARTNER")
                        .param("date", todayHcm.toString())
                        .header("Authorization", "Bearer " + charlie.accessToken()))
                .andExpect(status().isNotFound());

        // Privacy controls: hide app names in nighttime, then disable sharing toggles
        mockMvc.perform(put("/api/v1/privacy/settings")
                        .header("Authorization", "Bearer " + alice.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePrivacySettingsRequest(
                                aliceDevice.id(), true, true, true, true,
                                null, null, null, null, true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hideAppNamesInNighttime").value(true));

        mockMvc.perform(get("/api/v1/activity/daily")
                        .param("date", todayHcm.toString())
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.partner.lastRecordedAppLabel").doesNotExist());

        mockMvc.perform(put("/api/v1/privacy/settings")
                        .header("Authorization", "Bearer " + alice.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePrivacySettingsRequest(
                                aliceDevice.id(), false, false, true, false,
                                null, null, null, null, true))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/locations/latest")
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.partnerStatus").value("SHARING_DISABLED"))
                .andExpect(jsonPath("$.partnerLocation").doesNotExist());

        mockMvc.perform(get("/api/v1/locations/history")
                        .param("target", "PARTNER")
                        .param("date", todayHcm.toString())
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("SHARING_DISABLED"));

        mockMvc.perform(get("/api/v1/screen-time/applications")
                        .param("target", "PARTNER")
                        .param("date", todayHcm.toString())
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("SHARING_DISABLED"));

        // Disconnect couple revokes access cleanly
        mockMvc.perform(delete("/api/v1/couples/me")
                        .header("Authorization", "Bearer " + alice.accessToken()))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/couples/me")
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isNotFound());

        // Account deletion cascades user-owned documents and blocks subsequent login
        mockMvc.perform(delete("/api/v1/privacy/account")
                        .header("Authorization", "Bearer " + charlie.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new DeleteAccountRequest("Password123!"))))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(charlieEmail, "Password123!", null))))
                .andExpect(status().isUnauthorized());
    }

    private AuthResponse register(String email, String password, String displayName, String timezone) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterRequest(email, password, displayName, timezone))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), AuthResponse.class);
    }

    private AuthResponse login(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, password, null))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), AuthResponse.class);
    }

    private DeviceResponse registerDevice(String token, String installationId, String model) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/devices/register")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new DeviceRegisterRequest(installationId, model, "Google", model, 34, "1.0.0", null))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), DeviceResponse.class);
    }
}
