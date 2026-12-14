package org.backend.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.session.Configuration;
import org.backend.dto.CourseDTO;
import org.backend.dto.NoteCreateRequest;
import org.backend.dto.NoteUpdateRequest;
import org.backend.dto.UpdateUserRequest;
import org.backend.entity.CurrentUser;
import org.backend.entity.Note;
import org.backend.entity.User;
import org.backend.mapper.AdminCourseMapper;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.CommentMapper;
import org.backend.mapper.CourseMapper;
import org.backend.mapper.NoteMapper;
import org.backend.mapper.UserMapper;
import org.backend.service.AdminCourseService;
import org.backend.service.CommentService;
import org.backend.service.ContentComplianceService;
import org.backend.service.CourseService;
import org.backend.service.EmailVerificationService;
import org.backend.service.NoteBloomFilterService;
import org.backend.service.NoteService;
import org.backend.service.UserService;
import org.backend.utils.JwtUtils;
import org.backend.utils.UserContextHolder;
import org.backend.vo.CommentItemVO;
import org.backend.vo.CourseListItemVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.concurrent.ConcurrentMapCacheManager;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.support.PropertySourcesPlaceholderConfigurer;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.InputStream;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DiscoveryCacheAndSqlTest {

    @EnableCaching
    static class CacheTestConfig {
        @Bean
        static PropertySourcesPlaceholderConfigurer propertySourcesPlaceholderConfigurer() {
            return new PropertySourcesPlaceholderConfigurer();
        }

        @Bean
        CacheManager cacheManager() {
            return new ConcurrentMapCacheManager(
                    "course",
                    "note:list",
                    "note:search",
                    "note:comments",
                    "adminStats",
                    "user:stats",
                    "user:notes",
                    "user:collections",
                    "admin:comment:list",
                    "admin:comment:noteTitles"
            );
        }

        @Bean
        CourseMapper courseMapper() {
            return mock(CourseMapper.class);
        }

        @Bean
        NoteMapper noteMapper() {
            return mock(NoteMapper.class);
        }

        @Bean
        CommentMapper commentMapper() {
            return mock(CommentMapper.class);
        }

        @Bean
        AiChatMessageMapper aiChatMessageMapper() {
            return mock(AiChatMessageMapper.class);
        }

        @Bean
        AiChatSessionMapper aiChatSessionMapper() {
            return mock(AiChatSessionMapper.class);
        }

        @Bean
        ContentComplianceService contentComplianceService() {
            return mock(ContentComplianceService.class);
        }

        @Bean
        AdminCourseMapper adminCourseMapper() {
            return mock(AdminCourseMapper.class);
        }

        @Bean
        UserMapper userMapper() {
            return mock(UserMapper.class);
        }

        @Bean
        PasswordEncoder passwordEncoder() {
            return mock(PasswordEncoder.class);
        }

        @Bean
        JwtUtils jwtUtils() {
            return mock(JwtUtils.class);
        }

        @Bean
        EmailVerificationService emailVerificationService() {
            return mock(EmailVerificationService.class);
        }

        @Bean
        CourseService courseService(CourseMapper courseMapper) {
            CourseServiceImpl impl = new CourseServiceImpl();
            ReflectionTestUtils.setField(impl, "courseMapper", courseMapper);
            return impl;
        }

        @Bean
        NoteBloomFilterService noteBloomFilterService() {
            return mock(NoteBloomFilterService.class);
        }

        @Bean
        NoteCacheService noteCacheService(NoteMapper noteMapper, CommentMapper commentMapper) {
            NoteCacheService impl = new NoteCacheService();
            ReflectionTestUtils.setField(impl, "noteMapper", noteMapper);
            ReflectionTestUtils.setField(impl, "commentMapper", commentMapper);
            return impl;
        }

        @Bean
        CommentService commentService(
                CommentMapper commentMapper,
                NoteMapper noteMapper,
                CacheManager cacheManager,
                ContentComplianceService contentComplianceService,
                NoteBloomFilterService noteBloomFilterService,
                NoteCacheService noteCacheService
        ) {
            CommentServiceImpl impl = new CommentServiceImpl();
            ReflectionTestUtils.setField(impl, "commentMapper", commentMapper);
            ReflectionTestUtils.setField(impl, "noteMapper", noteMapper);
            ReflectionTestUtils.setField(impl, "cacheManager", cacheManager);
            ReflectionTestUtils.setField(impl, "contentComplianceService", contentComplianceService);
            ReflectionTestUtils.setField(impl, "noteBloomFilterService", noteBloomFilterService);
            ReflectionTestUtils.setField(impl, "noteCacheService", noteCacheService);
            return impl;
        }

        @Bean
        NoteService noteService(
                NoteMapper noteMapper,
                CourseMapper courseMapper,
                CommentMapper commentMapper,
                AiChatMessageMapper aiChatMessageMapper,
                AiChatSessionMapper aiChatSessionMapper,
                NoteCacheService noteCacheService,
                ContentComplianceService contentComplianceService
        ) {
            NoteServiceImpl impl = new NoteServiceImpl();
            ReflectionTestUtils.setField(impl, "noteMapper", noteMapper);
            ReflectionTestUtils.setField(impl, "courseMapper", courseMapper);
            ReflectionTestUtils.setField(impl, "commentMapper", commentMapper);
            ReflectionTestUtils.setField(impl, "aiChatMessageMapper", aiChatMessageMapper);
            ReflectionTestUtils.setField(impl, "aiChatSessionMapper", aiChatSessionMapper);
            ReflectionTestUtils.setField(impl, "noteCacheService", noteCacheService);
            ReflectionTestUtils.setField(impl, "contentComplianceService", contentComplianceService);
            return impl;
        }

        @Bean
        AdminCourseService adminCourseService(AdminCourseMapper adminCourseMapper) {
            AdminCourseServiceImpl impl = new AdminCourseServiceImpl();
            ReflectionTestUtils.setField(impl, "adminCourseMapper", adminCourseMapper);
            return impl;
        }

        @Bean
        UserService userService(
                UserMapper userMapper,
                NoteMapper noteMapper,
                PasswordEncoder passwordEncoder,
                JwtUtils jwtUtils,
                EmailVerificationService emailVerificationService
        ) {
            UserServiceImpl impl = new UserServiceImpl();
            ReflectionTestUtils.setField(impl, "userMapper", userMapper);
            ReflectionTestUtils.setField(impl, "noteMapper", noteMapper);
            ReflectionTestUtils.setField(impl, "passwordEncoder", passwordEncoder);
            ReflectionTestUtils.setField(impl, "jwtUtils", jwtUtils);
            ReflectionTestUtils.setField(impl, "emailVerificationService", emailVerificationService);
            return impl;
        }
    }

    private AnnotationConfigApplicationContext context;

    @BeforeEach
    void setUp() {
        context = new AnnotationConfigApplicationContext();
        context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("testProps", Map.of(
                "notepia.jwt.user-secret-key", "0123456789abcdef0123456789abcdef",
                "notepia.jwt.admin-secret-key", "abcdef0123456789abcdef0123456789",
                "notepia.jwt.user-ttl", "3600000",
                "notepia.jwt.admin-ttl", "3600000"
        )));
        context.register(CacheTestConfig.class);
        context.refresh();
        UserContextHolder.set(new CurrentUser(7, 0));
    }

    @AfterEach
    void tearDown() {
        PageHelper.clearPage();
        UserContextHolder.clear();
        if (context != null) {
            context.close();
        }
    }

    @Test
    void courseCacheUsesV2KeyAndIsEvictedAcrossNoteUserAndAdminCourseWrites() {
        CacheManager cacheManager = context.getBean(CacheManager.class);
        CourseMapper courseMapper = context.getBean(CourseMapper.class);
        NoteMapper noteMapper = context.getBean(NoteMapper.class);
        AdminCourseMapper adminCourseMapper = context.getBean(AdminCourseMapper.class);
        UserMapper userMapper = context.getBean(UserMapper.class);
        PasswordEncoder passwordEncoder = context.getBean(PasswordEncoder.class);

        CourseService courseService = context.getBean(CourseService.class);
        NoteService noteService = context.getBean(NoteService.class);
        AdminCourseService adminCourseService = context.getBean(AdminCourseService.class);
        UserService userService = context.getBean(UserService.class);

        LocalDateTime now = LocalDateTime.of(2026, 11, 28, 12, 0);
        when(courseMapper.findAll()).thenReturn(List.of(
                new CourseListItemVO(9, "计算机网络", "计算机科学与技术学院", now, now, 3)
        ));
        when(courseMapper.countById(9)).thenReturn(1);
        doAnswer(inv -> {
            Note note = inv.getArgument(0);
            note.setId(101);
            return 1;
        }).when(noteMapper).insert(any(Note.class));
        when(noteMapper.selectUserIdById(101)).thenReturn(7);
        when(noteMapper.update(any(Note.class))).thenReturn(1);
        when(noteMapper.deleteById(101)).thenReturn(1);
        when(adminCourseMapper.checkNameDepartmentExists(any(), any(), anyInt())).thenReturn(0);
        when(adminCourseMapper.countNotesByCourseId(9)).thenReturn(0);
        when(userMapper.getUserById(7)).thenReturn(
                User.builder().id(7).username("linche").password("encoded").build()
        );
        when(passwordEncoder.matches("secret", "encoded")).thenReturn(true);
        when(userMapper.deleteUser(7)).thenReturn(1);

        // 1. 命中 course::list:v2 缓存
        courseService.list();
        courseService.list();
        verify(courseMapper, times(1)).findAll();
        Cache courseCache = cacheManager.getCache("course");
        assertNotNull(courseCache);
        assertNotNull(courseCache.get("list:v2"));

        // 2. 笔记增/改/删/后台删均触发清理 course 缓存
        NoteCreateRequest createReq = new NoteCreateRequest();
        createReq.setTitle("标题");
        createReq.setContent("正文");
        createReq.setCourseId(9);
        noteService.create(createReq);
        assertNull(courseCache.get("list:v2"));

        courseService.list();
        NoteUpdateRequest updateReq = new NoteUpdateRequest();
        updateReq.setTitle("新标题");
        updateReq.setContent("新正文");
        updateReq.setCourseId(9);
        noteService.update(101, updateReq);
        assertNull(courseCache.get("list:v2"));

        courseService.list();
        noteService.delete(101);
        assertNull(courseCache.get("list:v2"));

        courseService.list();
        noteService.adminDelete(101);
        assertNull(courseCache.get("list:v2"));

        // 3. 管理员新增/更新/删除课程均触发清理 course 缓存
        CourseDTO courseDto = new CourseDTO();
        courseDto.setName("编译原理");
        courseDto.setDepartment("计算机科学与技术学院");

        courseService.list();
        adminCourseService.add(courseDto);
        assertNull(courseCache.get("list:v2"));

        courseService.list();
        adminCourseService.update(9, courseDto);
        assertNull(courseCache.get("list:v2"));

        courseService.list();
        adminCourseService.delete(9);
        assertNull(courseCache.get("list:v2"));

        // 4. 注销账号触发清理 course 缓存并确认再次读取走库
        courseService.list();
        userService.deleteAccount(7, "secret");
        assertNull(courseCache.get("list:v2"));
        courseService.list();
        verify(courseMapper, times(9)).findAll();
    }

    @Test
    void noteCacheServiceIsolatesSortAndCourseIdAndEscapesLikeWildcards() {
        CacheManager cacheManager = context.getBean(CacheManager.class);
        NoteMapper noteMapper = context.getBean(NoteMapper.class);
        NoteCacheService noteCacheService = context.getBean(NoteCacheService.class);

        when(noteMapper.list(any(), any(), any())).thenAnswer(inv -> {
            PageHelper.clearPage();
            return new Page<NoteListItemVO>(1, 10);
        });
        when(noteMapper.search(any(), any(), any())).thenAnswer(inv -> {
            PageHelper.clearPage();
            return new Page<NoteSearchItemVO>(1, 10);
        });

        noteCacheService.list(9, null, "latest", 1, 10);
        noteCacheService.list(9, null, "latest", 1, 10);
        noteCacheService.list(9, null, "popular", 1, 10);
        verify(noteMapper, times(1)).list(9, null, "latest");
        verify(noteMapper, times(1)).list(9, null, "popular");

        noteCacheService.search("50%_\\a", 9, "popular", 1, 10);
        noteCacheService.search("50%_\\a", 9, "popular", 1, 10);
        noteCacheService.search("50%_\\a", null, "latest", 1, 10);
        verify(noteMapper, times(1)).search("50\\%\\_\\\\a", 9, "popular");
        verify(noteMapper, times(1)).search("50\\%\\_\\\\a", null, "latest");

        Cache listCache = cacheManager.getCache("note:list");
        Cache searchCache = cacheManager.getCache("note:search");
        assertNotNull(listCache);
        assertNotNull(searchCache);
        assertNotNull(listCache.get("page:1:pageSize:10:courseId:9:username::sort:latest"));
        assertNotNull(listCache.get("page:1:pageSize:10:courseId:9:username::sort:popular"));
        assertNotNull(searchCache.get("keyword:50%_\\a:courseId:9:sort:popular:page:1:pageSize:10"));
        assertNotNull(searchCache.get("keyword:50%_\\a:courseId:all:sort:latest:page:1:pageSize:10"));
    }

    @Test
    void userNicknameAndAdminCourseUpdatesEvictSearchAndNoteCaches() {
        CacheManager cacheManager = context.getBean(CacheManager.class);
        UserMapper userMapper = context.getBean(UserMapper.class);
        AdminCourseMapper adminCourseMapper = context.getBean(AdminCourseMapper.class);
        NoteMapper noteMapper = context.getBean(NoteMapper.class);

        UserService userService = context.getBean(UserService.class);
        AdminCourseService adminCourseService = context.getBean(AdminCourseService.class);
        NoteCacheService noteCacheService = context.getBean(NoteCacheService.class);

        when(noteMapper.list(any(), any(), any())).thenAnswer(inv -> {
            PageHelper.clearPage();
            return new Page<NoteListItemVO>(1, 10);
        });
        when(noteMapper.search(any(), any(), any())).thenAnswer(inv -> {
            PageHelper.clearPage();
            return new Page<NoteSearchItemVO>(1, 10);
        });
        when(userMapper.getUserById(7)).thenReturn(
                User.builder().id(7).username("linche").nickname("旧昵称").bio("简介").build()
        );
        when(userMapper.update(any(User.class))).thenReturn(1);
        when(adminCourseMapper.checkNameDepartmentExists(any(), any(), anyInt())).thenReturn(0);

        Cache noteListCache = cacheManager.getCache("note:list");
        Cache noteSearchCache = cacheManager.getCache("note:search");
        assertNotNull(noteListCache);
        assertNotNull(noteSearchCache);

        noteCacheService.list(9, null, "latest", 1, 10);
        noteCacheService.search("TCP", 9, "latest", 1, 10);

        // bio-only 更新不清理 note:search
        UpdateUserRequest bioOnly = new UpdateUserRequest();
        bioOnly.setBio("新简介");
        userService.updateUser(7, bioOnly);
        assertNotNull(noteSearchCache.get("keyword:TCP:courseId:9:sort:latest:page:1:pageSize:10"));

        // 更新 nickname 清理 note:search 与 note:list
        UpdateUserRequest nicknameReq = new UpdateUserRequest();
        nicknameReq.setNickname("新昵称");
        userService.updateUser(7, nicknameReq);
        assertNull(noteListCache.get("page:1:pageSize:10:courseId:9:username::sort:latest"));
        assertNull(noteSearchCache.get("keyword:TCP:courseId:9:sort:latest:page:1:pageSize:10"));

        // 管理员更新课程名/院系同时清理 note:list 与 note:search
        noteCacheService.list(9, null, "popular", 1, 10);
        noteCacheService.search("TCP", null, "popular", 1, 10);
        CourseDTO courseDto = new CourseDTO();
        courseDto.setName("计算机网络（修订）");
        courseDto.setDepartment("计算机科学与技术学院");
        adminCourseService.update(9, courseDto);

        assertNull(noteListCache.get("page:1:pageSize:10:courseId:9:username::sort:popular"));
        assertNull(noteSearchCache.get("keyword:TCP:courseId:all:sort:popular:page:1:pageSize:10"));
        verify(noteMapper, times(1)).list(eq(9), eq(null), eq("popular"));
    }

    @Test
    void mybatisXmlMappersEmitExpectedSqlForCourseCountsSortingAndScopedSearch() throws Exception {
        Configuration configuration = new Configuration();
        configuration.setMapUnderscoreToCamelCase(true);

        for (String xmlPath : List.of(
                "org/backend/mapper/CourseMapper.xml",
                "org/backend/mapper/NoteMapper.xml"
        )) {
            ClassPathResource resource = new ClassPathResource(xmlPath);
            try (InputStream is = resource.getInputStream()) {
                XMLMapperBuilder builder = new XMLMapperBuilder(
                        is,
                        configuration,
                        resource.getPath(),
                        configuration.getSqlFragments()
                );
                builder.parse();
            }
        }

        // 1. CourseMapper.findAll SQL 检查
        MappedStatement findAllMs = configuration.getMappedStatement("org.backend.mapper.CourseMapper.findAll");
        String findAllSql = findAllMs.getBoundSql(null).getSql().toLowerCase().replaceAll("\\s+", " ");
        assertTrue(findAllSql.contains("left join note"));
        assertTrue(findAllSql.contains("count(n.id) as note_count"));
        assertTrue(findAllSql.contains("group by c.id, c.name, c.department, c.create_time, c.update_time"));
        assertTrue(findAllSql.contains("order by c.id asc"));

        // 2. NoteMapper.list 排序分支检查
        MappedStatement listMs = configuration.getMappedStatement("org.backend.mapper.NoteMapper.list");
        Map<String, Object> listLatestParam = new HashMap<>();
        listLatestParam.put("courseId", 9);
        listLatestParam.put("sort", "latest");
        String listLatestSql = listMs.getBoundSql(listLatestParam).getSql().toLowerCase().replaceAll("\\s+", " ");
        assertTrue(listLatestSql.contains("order by n.create_time desc, n.id desc"));

        Map<String, Object> listPopularParam = new HashMap<>();
        listPopularParam.put("courseId", 9);
        listPopularParam.put("sort", "popular");
        String listPopularSql = listMs.getBoundSql(listPopularParam).getSql().toLowerCase().replaceAll("\\s+", " ");
        assertTrue(listPopularSql.contains("order by n.view_count desc, n.create_time desc, n.id desc"));

        // 3. NoteMapper.search 括号隔离、nickname、ESCAPE '\\'、courseId 与排序检查
        MappedStatement searchMs = configuration.getMappedStatement("org.backend.mapper.NoteMapper.search");
        Map<String, Object> searchParams = new HashMap<>();
        searchParams.put("keyword", "TCP");
        searchParams.put("courseId", 9);
        searchParams.put("sort", "popular");
        BoundSql searchBoundSql = searchMs.getBoundSql(searchParams);
        String searchSql = searchBoundSql.getSql().toLowerCase().replaceAll("\\s+", " ");

        assertTrue(searchSql.contains("u.nickname"));
        assertTrue(searchSql.contains("escape '\\\\'"));
        assertTrue(searchSql.contains("and n.course_id = ?"));
        assertTrue(searchSql.contains("( n.title like concat('%', ?, '%') escape '\\\\'"));
        assertTrue(searchSql.contains("order by n.view_count desc, n.create_time desc, n.id desc"));
        assertEquals(5, searchBoundSql.getParameterMappings().size());
    }

    @Test
    void commentListUsesBloomFilterGateAndCachesViaNoteCacheService() {
        CacheManager cacheManager = context.getBean(CacheManager.class);
        NoteMapper noteMapper = context.getBean(NoteMapper.class);
        CommentMapper commentMapper = context.getBean(CommentMapper.class);
        NoteBloomFilterService bloomFilterService = context.getBean(NoteBloomFilterService.class);
        CommentService commentService = context.getBean(CommentService.class);

        when(bloomFilterService.mightContain(999_999)).thenReturn(false);
        assertThrows(org.backend.exception.BusinessException.class,
                () -> commentService.listByNoteId(999_999));
        verify(noteMapper, never()).selectUserIdById(999_999);
        verify(commentMapper, never()).selectByNoteId(999_999);

        CommentItemVO comment = new CommentItemVO();
        comment.setId(7);
        comment.setNoteId(54);
        when(bloomFilterService.mightContain(54)).thenReturn(true);
        when(noteMapper.selectUserIdById(54)).thenReturn(2);
        when(commentMapper.selectByNoteId(54)).thenReturn(List.of(comment));

        List<CommentItemVO> first = commentService.listByNoteId(54);
        List<CommentItemVO> second = commentService.listByNoteId(54);

        assertEquals(1, first.size());
        assertEquals(1, second.size());
        verify(noteMapper, times(1)).selectUserIdById(54);
        verify(commentMapper, times(1)).selectByNoteId(54);

        Cache commentsCache = cacheManager.getCache("note:comments");
        assertNotNull(commentsCache);
        assertNotNull(commentsCache.get("noteId:54"));
    }
}
