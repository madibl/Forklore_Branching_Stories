package com.team2c.forklore.tag;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.team2c.forklore.story.Story;
import com.team2c.forklore.story.StoryRepository;
import com.team2c.forklore.user.User;
import com.team2c.forklore.user.UserRepository;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;

/**
 * Verifies the tag table and the story-to-tag association. Uses the full application context so
 * the in-memory database runs in MySQL mode, like the story controller tests.
 */
@SpringBootTest
@Transactional
class TagRepositoryTest {

    @Autowired
    private TagRepository tags;

    @Autowired
    private StoryRepository stories;

    @Autowired
    private UserRepository users;

    @Autowired
    private EntityManager entityManager;

    private Story saveStory(String title) {
        User owner = users.save(new User("owner" + title, title + "@example.com", "hash"));
        return stories.saveAndFlush(new Story(owner.getId(), title, null));
    }

    /** Tag names are unique. */
    @Test
    void rejectsDuplicateTagName() {
        tags.saveAndFlush(new Tag("fantasy"));

        assertThrows(DataIntegrityViolationException.class,
                () -> tags.saveAndFlush(new Tag("fantasy")));
    }

    /** Tags come back sorted by name. */
    @Test
    void listsTagsSortedByName() {
        tags.saveAll(List.of(new Tag("mystery"), new Tag("fantasy"), new Tag("horror")));

        List<String> names = tags.findAllByOrderByNameAsc().stream().map(Tag::getName).toList();

        assertEquals(List.of("fantasy", "horror", "mystery"), names);
    }

    /** A story can have zero or many tags, and one tag can be on many stories. */
    @Test
    void storyHasZeroOrManyTagsAndTagIsShared() {
        Tag fantasy = tags.save(new Tag("fantasy"));
        Tag horror = tags.save(new Tag("horror"));
        Story first = saveStory("one");
        Story second = saveStory("two");
        first.setTags(Set.of(fantasy, horror));
        second.setTags(Set.of(fantasy));
        stories.flush();
        entityManager.clear();

        assertEquals(2, stories.findById(first.getId()).orElseThrow().getTags().size());
        assertEquals(1, stories.findById(second.getId()).orElseThrow().getTags().size());
        assertTrue(saveStory("three").getTags().isEmpty());
    }

    /** Deleting a story removes its story_tags rows but keeps the tag. */
    @Test
    void deletingStoryRemovesItsTagLinks() {
        Tag fantasy = tags.save(new Tag("fantasy"));
        Story story = saveStory("one");
        story.setTags(Set.of(fantasy));
        stories.flush();

        stories.delete(story);
        stories.flush();
        entityManager.clear();

        Number links = (Number) entityManager
                .createNativeQuery("SELECT COUNT(*) FROM story_tags").getSingleResult();
        assertEquals(0, links.intValue());
        assertEquals(1, tags.count());
    }
}
