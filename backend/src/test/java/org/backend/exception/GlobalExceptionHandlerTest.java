package org.backend.exception;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

/**
 * 用 standaloneSetup 避免拉起完整 ApplicationContext（项目依赖 MySQL/Redis 在测试时不可用）。
 * Spring 6.1+ DispatcherServlet 的 throwExceptionIfNoHandlerFound 行为默认为 true，无需额外配置。
 */
class GlobalExceptionHandlerTest {

    private final MockMvc mvc = MockMvcBuilders
            .standaloneSetup(new TestController())
            .setControllerAdvice(new GlobalExceptionHandler())
            .build();

    @Test
    void methodNotSupported_returnsFriendlyMessage() throws Exception {
        mvc.perform(post("/__test/echo/1"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("请求方法不被支持"));
    }

    @Test
    void typeMismatch_returnsFriendlyMessage() throws Exception {
        mvc.perform(get("/__test/echo/abc"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("请求参数类型不正确"));
    }

    @Test
    void notReadable_returnsFriendlyMessage() throws Exception {
        mvc.perform(post("/__test/body")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("not-json"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("请求体格式不正确"));
    }

    @Test
    void noHandlerFound_returnsFriendlyMessage() throws Exception {
        mvc.perform(get("/__test/does-not-exist"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("请求的资源不存在"));
    }

    @Test
    void maxUploadSizeExceeded_returnsFriendlyMessage() throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "big.bin", "application/octet-stream", new byte[]{1, 2, 3});
        mvc.perform(multipart("/__test/upload-too-big").file(file))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("上传文件大小超出限制"));
    }

    @Test
    void mediaTypeNotSupported_returnsFriendlyMessage() throws Exception {
        mvc.perform(post("/__test/body")
                        .contentType(MediaType.APPLICATION_XML)
                        .content("<x/>"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("请求格式不被支持"));
    }

    @Test
    void missingRequestParam_returnsFriendlyMessage() throws Exception {
        mvc.perform(get("/__test/need-param"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value(containsString("缺少必需的请求参数")));
    }

    @Test
    void missingRequestPart_returnsFriendlyMessage() throws Exception {
        mvc.perform(multipart("/__test/need-part"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value(containsString("缺少必需的请求体部分")));
    }

    @Test
    void uncaught_returnsTraceIdMessage() throws Exception {
        mvc.perform(get("/__test/boom"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message", containsString("错误编号：")))
                .andExpect(jsonPath("$.message", matchesPattern(".*错误编号：[a-f0-9]{8}）$")));
    }

    @RestController
    @RequestMapping("/__test")
    static class TestController {
        @GetMapping("/echo/{id}")
        String echo(@PathVariable Integer id) {
            return "ok-" + id;
        }

        @PostMapping("/body")
        String body(@RequestBody Map<String, Object> body) {
            return body.toString();
        }

        @PostMapping("/upload-too-big")
        String uploadTooBig(@RequestPart("file") MultipartFile file) {
            throw new MaxUploadSizeExceededException(1L);
        }

        @GetMapping("/need-param")
        String needParam(@RequestParam("q") String q) {
            return q;
        }

        @PostMapping("/need-part")
        String needPart(@RequestPart("doc") MultipartFile doc) {
            return doc.getOriginalFilename();
        }

        @GetMapping("/boom")
        String boom() {
            throw new RuntimeException("boom");
        }
    }
}
