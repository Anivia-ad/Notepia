package org.backend.controller;

import org.backend.entity.CurrentUser;
import org.backend.entity.User;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.mapper.UserMapper;
import org.backend.properties.AvatarStorageProperties;
import org.backend.service.UserService;
import org.backend.service.impl.AvatarStorageServiceImpl;
import org.backend.utils.UserContextHolder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.backend.constant.MessageConstant.AVATAR_FILE_TYPE_INVALID;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AvatarFileControllerTest {

    private static final byte[] PNG_BYTES = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01};

    @TempDir
    Path tempDir;

    private final UserMapper userMapper = mock(UserMapper.class);
    private AvatarStorageServiceImpl storageService;
    private MockMvc fileMvc;
    private MockMvc userMvc;

    @BeforeEach
    void setUp() {
        AvatarStorageProperties properties = new AvatarStorageProperties();
        properties.setDir(tempDir.toString());
        properties.setMaxSizeBytes(2L * 1024 * 1024);
        storageService = new AvatarStorageServiceImpl(properties, userMapper);

        AvatarFileController fileController = new AvatarFileController(storageService);
        fileMvc = MockMvcBuilders
                .standaloneSetup(fileController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        UserController userController = new UserController();
        ReflectionTestUtils.setField(userController, "userService", mock(UserService.class));
        ReflectionTestUtils.setField(userController, "avatarStorageService", storageService);
        userMvc = MockMvcBuilders
                .standaloneSetup(userController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void getAvatarServesWhitelistedFileWithSecurityHeaders() throws Exception {
        Files.write(tempDir.resolve("u42_sample.png"), PNG_BYTES);

        fileMvc.perform(get("/api/files/avatars/u42_sample.png"))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "public, max-age=604800"))
                .andExpect(content().bytes(PNG_BYTES));
    }

    @Test
    void getAvatarReturns404ForMissingDisallowedOrTraversalPaths() throws Exception {
        Files.writeString(tempDir.resolve("evil.svg"), "<svg/>");

        fileMvc.perform(get("/api/files/avatars/not_exists.png"))
                .andExpect(status().isNotFound());

        fileMvc.perform(get("/api/files/avatars/evil.svg"))
                .andExpect(status().isNotFound());

        fileMvc.perform(get("/api/files/avatars/a..b.png"))
                .andExpect(status().isNotFound());

        fileMvc.perform(get("/api/files/avatars/..%2Ffoo.png"))
                .andExpect(status().isNotFound());
    }

    @Test
    void uploadAvatarEndpointPersistsAndReturnsPublicRelativePath() throws Exception {
        when(userMapper.getUserById(15)).thenReturn(User.builder().id(15).avatar("/images/default-avatar.png").build());
        when(userMapper.update(any(User.class))).thenReturn(1);

        UserContextHolder.set(new CurrentUser(15, 0));
        try {
            MockMultipartFile validPng = new MockMultipartFile("file", "wechat.png", "image/png", PNG_BYTES);
            String responseJson = userMvc.perform(multipart("/api/user/avatar").file(validPng))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value(1))
                    .andExpect(jsonPath("$.data.avatar").isString())
                    .andReturn()
                    .getResponse()
                    .getContentAsString(StandardCharsets.UTF_8);

            int start = responseJson.indexOf("/api/files/avatars/");
            int end = responseJson.indexOf('"', start);
            String avatarUrl = responseJson.substring(start, end);

            fileMvc.perform(get(avatarUrl))
                    .andExpect(status().isOk())
                    .andExpect(content().bytes(PNG_BYTES));

            MockMultipartFile invalidFile = new MockMultipartFile("file", "bad.png", "image/png", "plain".getBytes(StandardCharsets.UTF_8));
            userMvc.perform(multipart("/api/user/avatar").file(invalidFile))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value(0))
                    .andExpect(jsonPath("$.message").value(AVATAR_FILE_TYPE_INVALID));
        } finally {
            UserContextHolder.clear();
        }
    }
}
