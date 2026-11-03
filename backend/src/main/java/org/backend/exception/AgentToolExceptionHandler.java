package org.backend.exception;

import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.backend.controller.AgentToolController;
import org.backend.enums.AgentToolError;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.BindException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** This callback must bypass the public Result wrapper, including malformed bodies and runtime errors. */
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = AgentToolController.class)
@Slf4j
public class AgentToolExceptionHandler {
    @ExceptionHandler(AgentToolException.class)
    public ResponseEntity<byte[]> handleTool(AgentToolException error) { return response(error.error()); }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentNotValidException.class,
            ConstraintViolationException.class, BindException.class})
    public ResponseEntity<byte[]> handleInvalid(Exception ignored) { return response(AgentToolError.INVALID_TOOL_ARGUMENT); }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<byte[]> handleUnexpected(Exception error) {
        log.warn("Agent callback failed: phase=http, errorType={}", error.getClass().getSimpleName());
        return response(AgentToolError.TOOL_EXECUTION_FAILED);
    }

    private ResponseEntity<byte[]> response(AgentToolError error) {
        return ResponseEntity.status(error.status()).contentType(MediaType.APPLICATION_JSON).body(error.body());
    }
}
