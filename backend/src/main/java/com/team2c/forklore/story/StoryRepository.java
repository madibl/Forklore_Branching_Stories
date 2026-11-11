package com.team2c.forklore.story;

import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Repository for reading and writing {@link Story} rows. */
public interface StoryRepository extends JpaRepository<Story, Long> {

    /**
     * Finds the stories a user owns.
     *
     * @param ownerId the owner's user id
     * @return the owned stories, possibly empty
     */
    List<Story> findByOwnerId(Long ownerId);

    /**
     * Finds the stories a user was added to as a collaborator, with the role they hold.
     *
     * @param userId the collaborator's user id
     * @return rows of {@code [Story, CollaboratorRole]}, possibly empty
     */
    @Query("select s, c.role from Story s, Collaborator c "
            + "where c.id.storyId = s.id and c.id.userId = :userId")
    List<Object[]> findCollaboratingStories(@Param("userId") Long userId);

    /**
     * Finds one page of public, published stories whose title or description matches a text
     * pattern and that carry every one of the given tags.
     *
     * @param pattern a lower-case SQL LIKE pattern using {@code !} as the escape character;
     *     {@code "%"} matches everything
     * @param tagNames lower-case tag names; pass any placeholder list when {@code tagCount} is 0
     * @param tagCount how many distinct tags a story must have from {@code tagNames}; 0 turns
     *     the tag filter off
     * @param pageable which page to load and how to sort it
     * @return the page of stories
     */
    @Query("select s from Story s "
            + "where s.visibility = com.team2c.forklore.story.StoryVisibility.PUBLIC "
            + "and s.status = com.team2c.forklore.story.StoryStatus.PUBLISHED "
            + "and (lower(s.title) like :pattern escape '!' "
            + "or lower(coalesce(s.description, '')) like :pattern escape '!') "
            + "and (:tagCount = 0 or (select count(t) from Story s2 join s2.tags t "
            + "where s2.id = s.id and lower(t.name) in :tagNames) = :tagCount)")
    Page<Story> searchPublished(@Param("pattern") String pattern,
            @Param("tagNames") Collection<String> tagNames, @Param("tagCount") long tagCount,
            Pageable pageable);
}
