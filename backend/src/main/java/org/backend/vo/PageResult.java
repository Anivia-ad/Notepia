package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * 分页响应数据。
 *
 * @param <T> 当前页列表项类型
 */

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PageResult<T> {
    private Long total;

    private List<T> rows;
}
