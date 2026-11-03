# Spring Cache 分页查询缓存做法

本文总结 `GET /api/note` 对 `list(NotePageQueryParam queryParam)` 做分页查询缓存时的推荐实现方式。

## 背景

`NoteServiceImpl.list()` 不是简单透传参数，而是会先做参数规范化：

- `page == null || page < 1` 时改成 `1`
- `pageSize == null || pageSize < 1` 时改成 `10`
- `pageSize > 50` 时改成 `50`
- `username` 会执行 `trim`

因此不能直接把原始 `NotePageQueryParam` 作为缓存 key。

## 不直接缓存 list(NotePageQueryParam) 的原因

`@Cacheable` 的 key 会在方法体执行前计算。

如果直接写在 `list(NotePageQueryParam queryParam)` 上，并使用原始 `queryParam` 生成 key，会导致下面这些等价请求进入不同缓存：

```text
page=null  -> 实际 page=1
page=0     -> 实际 page=1
page=-1    -> 实际 page=1

pageSize=null -> 实际 pageSize=10
pageSize=0    -> 实际 pageSize=10
pageSize=999  -> 实际 pageSize=50

username=" 张三 " -> 实际 username="张三"
username="张三"   -> 实际 username="张三"
```

正确做法是：先规范化参数，再把规范化后的值交给缓存方法。

## 推荐结构

推荐将逻辑拆成两层：

- `NoteServiceImpl.list()`：负责参数规范化。
- `NotePageCacheService.list()`：负责执行分页查询，并承载 `@Cacheable`。

建议新增文件：

```text
backend/src/main/java/org/backend/service/impl/NotePageCacheService.java
```

## NoteServiceImpl 调用方式

在 `NoteServiceImpl` 中注入 `NotePageCacheService`：

```java
@Autowired
private NotePageCacheService notePageCacheService;
```

`list()` 方法中先规范化参数，再调用缓存服务：

```java
@Override
public PageResult<NoteListItemVO> list(NotePageQueryParam queryParam) {
    int page = normalizePage(queryParam.getPage());
    int pageSize = normalizePageSize(queryParam.getPageSize());
    String username = StrUtil.trim(queryParam.getUsername());

    return notePageCacheService.list(
            queryParam.getCourseId(),
            username,
            page,
            pageSize
    );
}
```

## NotePageCacheService 示例

```java
package org.backend.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import org.backend.mapper.NoteMapper;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.PageResult;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class NotePageCacheService {

    private final NoteMapper noteMapper;

    public NotePageCacheService(NoteMapper noteMapper) {
        this.noteMapper = noteMapper;
    }

    @Cacheable(
            cacheNames = "note:list",
            key = "'courseId:' + (#courseId == null ? 'all' : #courseId)"
                    + " + ':username:' + (#username == null ? '' : #username)"
                    + " + ':page:' + #page"
                    + " + ':pageSize:' + #pageSize"
    )
    public PageResult<NoteListItemVO> list(Integer courseId, String username, int page, int pageSize) {
        PageHelper.startPage(page, pageSize);

        List<NoteListItemVO> noteList = noteMapper.list(courseId, username);
        Page<NoteListItemVO> p = (Page<NoteListItemVO>) noteList;

        return new PageResult<>(p.getTotal(), p.getResult());
    }
}
```

## 为什么要拆出独立 Bean

这样做是为了避免同类自调用绕过 Spring AOP 代理。

`@Cacheable` 依赖 Spring AOP 代理拦截方法调用。只有调用路径经过 Spring 容器创建的代理对象，缓存逻辑才会生效。

下面这种写法不会触发缓存：

```java
@Service
public class NoteServiceImpl {

    public PageResult<NoteListItemVO> list(NotePageQueryParam queryParam) {
        return listCached(...);
    }

    @Cacheable(cacheNames = "note:list", key = "...")
    public PageResult<NoteListItemVO> listCached(...) {
        ...
    }
}
```

原因是同一个类内部调用本质上是 `this.listCached(...)`，没有经过 Spring 代理。

拆成独立 Bean 后，调用路径变成：

```text
NoteServiceImpl -> NotePageCacheService 代理对象 -> @Cacheable 方法
```

此时缓存拦截器会先查 Redis；未命中时执行查询方法，并把结果写入缓存。

## 缓存 key 顺序

建议把业务筛选字段放前面，分页字段放后面：

```text
courseId -> username -> page -> pageSize
```

示例 Redis key：

```text
note:list::courseId:1:username:张三:page:1:pageSize:10
```

这样做不会提升 Redis 精确 `GET` 的性能，但有利于排查、按前缀扫描、按业务维度观察缓存。

不要把 `SCAN MATCH` 当作高性能清理机制。大量缓存清理仍应优先使用 Spring Cache 的驱逐策略，或专门的 Redis key 管理方案。

如果 `username` 可能很长，或可能包含较复杂的特殊字符，生产环境可以考虑对 `username` 做 hash，避免 key 过长。

## 写操作缓存失效

笔记新增、修改、删除会影响列表页，应清理 `note:list` 缓存。

推荐在这些方法上加：

```java
@CacheEvict(cacheNames = "note:list", allEntries = true)
```

适用方法：

```text
create()
update()
delete()
adminDelete()
```

## 浏览量实时性取舍

列表页包含 `viewCount`，而详情接口会递增浏览量。

如果列表缓存保留 5 分钟，浏览量可能短时间不实时。课程项目或演示系统通常可以接受这个取舍。

如果要求列表浏览量实时，可以在详情接口递增浏览量后也清理 `note:list`，但这样详情访问越频繁，列表缓存命中率越低。

## 总结

分页查询缓存的关键点是：

1. 不缓存原始 `NotePageQueryParam`。
2. 先在 `NoteServiceImpl.list()` 中规范化 `page`、`pageSize`、`username`。
3. 把规范化后的参数传给独立的 `NotePageCacheService`。
4. 在 `NotePageCacheService` 的 public 方法上使用 `@Cacheable`。
5. 避免同类自调用，确保调用经过 Spring AOP 代理。
6. 写操作使用 `@CacheEvict(cacheNames = "note:list", allEntries = true)` 清理列表缓存。
7. 根据是否要求浏览量实时，决定详情浏览量递增后是否清理列表缓存。
