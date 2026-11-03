package org.backend.controller.admin;

import lombok.RequiredArgsConstructor;
import org.backend.entity.Result;
import org.backend.exception.BusinessException;
import org.backend.service.ContentComplianceService;
import org.backend.vo.ContentComplianceRuntimeStatusVO;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/admin/content-compliance")
public class AdminContentComplianceController {

    private static final String RELOAD_FAILED_MESSAGE =
            "内容合规配置重载失败";

    private final ContentComplianceService contentComplianceService;

    @GetMapping("/status")
    public Result<ContentComplianceRuntimeStatusVO> status() {
        return Result.success(
                contentComplianceService.getRuntimeStatus()
        );
    }

    @PostMapping("/reload")
    public Result<Void> reload() {
        try {
            contentComplianceService.reload();
            return Result.success();
        } catch (BusinessException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            throw new BusinessException(RELOAD_FAILED_MESSAGE);
        }
    }
}
