package org.backend.exception;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.backend.entity.Result;
import org.backend.enums.ErrorCode;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.mail.MailException;
import org.springframework.validation.BindException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.NoHandlerFoundException;

import java.util.UUID;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(BusinessException.class)
    public Result<Void> handleBusinessException(BusinessException e) {
        log.warn("业务异常: {}", e.getMessage());
        return Result.error(e.getErrorCode(), e.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public Result<Void> handleMethodArgumentNotValidException(MethodArgumentNotValidException e) {
        FieldError fieldError = e.getBindingResult().getFieldError();
        String message = fieldError == null ? ErrorCode.PARAM_ERROR.getDefaultMessage() : fieldError.getDefaultMessage();
        return Result.error(ErrorCode.PARAM_ERROR, message);
    }

    @ExceptionHandler(BindException.class)
    public Result<Void> handleBindException(BindException e) {
        FieldError fieldError = e.getBindingResult().getFieldError();
        String message = fieldError == null ? ErrorCode.PARAM_ERROR.getDefaultMessage() : fieldError.getDefaultMessage();
        return Result.error(ErrorCode.PARAM_ERROR, message);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public Result<Void> handleConstraintViolationException(ConstraintViolationException e) {
        String message = e.getConstraintViolations().stream()
                .findFirst()
                .map(violation -> violation.getMessage())
                .orElse(ErrorCode.PARAM_ERROR.getDefaultMessage());
        return Result.error(ErrorCode.PARAM_ERROR, message);
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public Result<Void> handleMethodNotSupported(HttpRequestMethodNotSupportedException e) {
        log.warn("请求方法不支持: {}", e.getMessage());
        return Result.error(ErrorCode.PARAM_ERROR, REQUEST_METHOD_NOT_SUPPORTED);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public Result<Void> handleMethodArgumentTypeMismatch(MethodArgumentTypeMismatchException e) {
        log.warn("请求参数类型不匹配: {}", e.getMessage());
        return Result.error(ErrorCode.PARAM_ERROR, REQUEST_PARAM_TYPE_ERROR);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public Result<Void> handleHttpMessageNotReadable(HttpMessageNotReadableException e) {
        log.warn("请求体解析失败: {}", e.getMessage());
        return Result.error(ErrorCode.PARAM_ERROR, REQUEST_BODY_FORMAT_ERROR);
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public Result<Void> handleHttpMediaTypeNotSupported(HttpMediaTypeNotSupportedException e) {
        log.warn("请求 Content-Type 不被支持: {}", e.getMessage());
        return Result.error(ErrorCode.PARAM_ERROR, REQUEST_MEDIA_TYPE_NOT_SUPPORTED);
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public Result<Void> handleMissingRequestParam(MissingServletRequestParameterException e) {
        log.warn("缺少请求参数: {}", e.getMessage());
        return Result.error(ErrorCode.PARAM_ERROR, MISSING_REQUEST_PARAM_PREFIX + e.getParameterName());
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    public Result<Void> handleMissingRequestPart(MissingServletRequestPartException e) {
        log.warn("缺少请求体部分: {}", e.getMessage());
        return Result.error(ErrorCode.PARAM_ERROR, MISSING_REQUEST_PART_PREFIX + e.getRequestPartName());
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public Result<Void> handleMaxUploadSizeExceeded(MaxUploadSizeExceededException e) {
        log.warn("上传文件超过大小限制: {}", e.getMessage());
        return Result.error(ErrorCode.PARAM_ERROR, MAX_UPLOAD_SIZE_EXCEEDED);
    }

    @ExceptionHandler(NoHandlerFoundException.class)
    public Result<Void> handleNoHandlerFound(NoHandlerFoundException e) {
        log.warn("未匹配到任何 handler: {} {}", e.getHttpMethod(), e.getRequestURL());
        return Result.error(ErrorCode.RESOURCE_NOT_FOUND, REQUEST_RESOURCE_NOT_FOUND);
    }

    @ExceptionHandler(DuplicateKeyException.class)
    public Result<Void> handleDuplicateKeyException(DuplicateKeyException e) {
        log.warn("数据库唯一约束冲突", e);
        return Result.error(ErrorCode.DUPLICATE_DATA);
    }

    @ExceptionHandler(RedisConnectionFailureException.class)
    public Result<Void> handleRedisConnectionFailureException(RedisConnectionFailureException e) {
        log.error("Redis 连接异常", e);
        return Result.error(ErrorCode.REDIS_UNAVAILABLE);
    }

    @ExceptionHandler(MailException.class)
    public Result<Void> handleMailException(MailException e) {
        log.error("邮件服务异常", e);
        return Result.error(ErrorCode.MAIL_UNAVAILABLE);
    }

    @ExceptionHandler(Exception.class)
    public Result<Void> handleException(Exception e) {
        String traceId = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        log.error("服务器异常 traceId={}", traceId, e);
        return Result.error(
                ErrorCode.SYSTEM_ERROR,
                ErrorCode.SYSTEM_ERROR.getDefaultMessage() + ERROR_TRACE_PREFIX + traceId + ERROR_TRACE_SUFFIX
        );
    }
}
