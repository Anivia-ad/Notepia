package org.backend.service;


/**
 * 笔记 ID 布隆过滤器服务，用于拦截不存在的 noteId 防止缓存穿透。
 */
public interface NoteBloomFilterService {

    /**
     * 将新创建的笔记 ID 写入布隆过滤器。
     */
    void add(Integer noteId);

    /**
     * 判断笔记 ID 是否可能存在。
     * 返回 false 表示一定不存在；返回 true 表示可能存在（需继续走缓存/数据库校验）。
     */
    boolean mightContain(Integer noteId);

    /**
     * 从数据库全量重新加载存量笔记 ID 并原子替换过滤器快照。
     */
    void rebuild();
}
