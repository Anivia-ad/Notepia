package org.backend.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.backend.entity.Note;
import org.backend.vo.CourseCollectionVO;
import org.backend.vo.NoteDetailVO;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.NoteSearchItemVO;

import java.util.List;

@Mapper
public interface NoteMapper {

    List<NoteListItemVO> list(@Param("courseId") Integer courseId,
                              @Param("username") String username,
                              @Param("sort") String sort);

    List<NoteSearchItemVO> search(@Param("keyword") String keyword,
                                  @Param("courseId") Integer courseId,
                                  @Param("sort") String sort);

    NoteDetailVO selectById(Integer id);

    int incrementViewCount(Integer id);

    int insert(Note note);

    Integer selectUserIdById(Integer id);

    int update(Note note);

    int deleteById(Integer id);

    List<NoteListItemVO> getNotesByUserId(@Param("userId") Integer userId,
                                          @Param("courseId") Integer courseId);

    int deleteByUserId(Integer userId);

    /**
     * 获取用户按课程分组的笔记合集统计
     */
    List<CourseCollectionVO> getCollectionsByUserId(Integer userId);

    /**
     * 查询所有存量笔记 ID，用于启动时预热布隆过滤器
     */
    @Select("SELECT id FROM note ORDER BY id ASC")
    List<Integer> selectAllIds();
}
