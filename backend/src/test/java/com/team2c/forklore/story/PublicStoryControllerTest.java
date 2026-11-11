package com.team2c.forklore.story;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.team2c.forklore.TestJwt;
import com.team2c.forklore.tag.Tag;
import com.team2c.forklore.tag.TagRepository;
import com.team2c.forklore.user.User;
import com.team2c.forklore.user.UserRepository;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** Tests {@code GET /api/stories} through the full stack on in-memory H2. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PublicStoryControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository users;

    @Autowired
    private StoryRepository stories;

    @Autowired
    private TagRepository tags;

    private User alice;
    private User bob;

    @BeforeEach
    void seed() {
        alice = users.save(new User("alice", "alice@example.com", "hash"));
        bob = users.save(new User("bob", "bob@example.com", "hash"));
    }

    /** Saves a story with the given status and visibility. */
    private Story saveStory(User owner, String title, StoryStatus status,
            StoryVisibility visibility) {
        Story story = new Story(owner.getId(), title, title + " description", visibility);
        story.edit(title, title + " description", status);
        return stories.saveAndFlush(story);
    }

    /** Only public, published stories are listed, even to the owner of a hidden one. */
    @Test
    void returnsOnlyPublicPublishedStories() throws Exception {
        saveStory(alice, "Visible", StoryStatus.PUBLISHED, StoryVisibility.PUBLIC);
        saveStory(alice, "Private", StoryStatus.PUBLISHED, StoryVisibility.PRIVATE);
        saveStory(alice, "Unlisted", StoryStatus.PUBLISHED, StoryVisibility.UNLISTED);
        saveStory(alice, "Draft", StoryStatus.DRAFT, StoryVisibility.PUBLIC);
        saveStory(alice, "Archived", StoryStatus.ARCHIVED, StoryVisibility.PUBLIC);

        mockMvc.perform(get("/api/stories").with(TestJwt.asUser(alice.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].title").value("Visible"))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    /** Each item has the card fields, the owner's username and sorted tags, and no content. */
    @Test
    void returnsCardFieldsWithOwnerUsernameAndTags() throws Exception {
        Tag fantasy = tags.save(new Tag("fantasy"));
        Tag mystery = tags.save(new Tag("mystery"));
        Story story = saveStory(bob, "Tagged", StoryStatus.PUBLISHED, StoryVisibility.PUBLIC);
        story.setTags(Set.of(mystery, fantasy));
        stories.flush();

        mockMvc.perform(get("/api/stories").with(TestJwt.asUser(alice.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(story.getId()))
                .andExpect(jsonPath("$.items[0].description").value("Tagged description"))
                .andExpect(jsonPath("$.items[0].ownerUsername").value("bob"))
                .andExpect(jsonPath("$.items[0].tags[0]").value("fantasy"))
                .andExpect(jsonPath("$.items[0].tags[1]").value("mystery"))
                .andExpect(jsonPath("$.items[0].updatedAt").exists())
                .andExpect(jsonPath("$.items[0].content").doesNotExist());
    }

    /** A story with no tags has an empty tags list. */
    @Test
    void returnsEmptyTagsForUntaggedStory() throws Exception {
        saveStory(alice, "Plain", StoryStatus.PUBLISHED, StoryVisibility.PUBLIC);

        mockMvc.perform(get("/api/stories").with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.items[0].tags.length()").value(0));
    }

    /** Pages are cut at the requested size, and the totals describe the whole result. */
    @Test
    void paginatesResults() throws Exception {
        for (int i = 1; i <= 5; i++) {
            saveStory(alice, "Story " + i, StoryStatus.PUBLISHED, StoryVisibility.PUBLIC);
        }

        mockMvc.perform(get("/api/stories").param("page", "1").param("size", "2")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(2))
                .andExpect(jsonPath("$.totalElements").value(5))
                .andExpect(jsonPath("$.totalPages").value(3));
    }

    /** A page past the end is empty rather than an error. */
    @Test
    void returnsEmptyItemsPastTheLastPage() throws Exception {
        saveStory(alice, "Only", StoryStatus.PUBLISHED, StoryVisibility.PUBLIC);

        mockMvc.perform(get("/api/stories").param("page", "5")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    /** The most recently updated story comes first. */
    @Test
    void ordersNewestFirst() throws Exception {
        saveStory(alice, "Older", StoryStatus.PUBLISHED, StoryVisibility.PUBLIC);
        saveStory(bob, "Newer", StoryStatus.PUBLISHED, StoryVisibility.PUBLIC);

        mockMvc.perform(get("/api/stories").with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.items[0].title").value("Newer"))
                .andExpect(jsonPath("$.items[1].title").value("Older"));
    }

    /** The default page size is used when none is given, and huge sizes are shortened. */
    @Test
    void usesDefaultAndMaximumPageSize() throws Exception {
        saveStory(alice, "One", StoryStatus.PUBLISHED, StoryVisibility.PUBLIC);

        mockMvc.perform(get("/api/stories").with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.size").value(PublicStoryService.DEFAULT_PAGE_SIZE));
        mockMvc.perform(get("/api/stories").param("size", "1000")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.size").value(PublicStoryService.MAX_PAGE_SIZE));
    }

    /** A negative page or a size below one is a bad request. */
    @Test
    void rejectsInvalidPagination() throws Exception {
        mockMvc.perform(get("/api/stories").param("page", "-1")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/stories").param("size", "0")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(status().isBadRequest());
    }

    /** A request without a login is rejected. */
    @Test
    void rejectsAnonymousRequest() throws Exception {
        mockMvc.perform(get("/api/stories"))
                .andExpect(status().isUnauthorized());
    }

    /** Saves a public, published story with a description and the named tags. */
    private Story saveTagged(User owner, String title, String description, String... tagNames) {
        Story story = saveStory(owner, title, StoryStatus.PUBLISHED, StoryVisibility.PUBLIC);
        story.edit(title, description, StoryStatus.PUBLISHED);
        Set<Tag> storyTags = new java.util.HashSet<>();
        for (String name : tagNames) {
            storyTags.add(tags.findAllByOrderByNameAsc().stream()
                    .filter(tag -> tag.getName().equals(name)).findFirst()
                    .orElseGet(() -> tags.save(new Tag(name))));
        }
        story.setTags(storyTags);
        return stories.saveAndFlush(story);
    }

    /** Text search ignores case and matches the title or the description. */
    @Test
    void searchesTitleAndDescriptionIgnoringCase() throws Exception {
        saveTagged(alice, "The DRAGON Keep", "A castle");
        saveTagged(bob, "Quiet Harbor", "Home of a sleeping dragon");
        saveTagged(bob, "Space Station", "Nothing here");

        mockMvc.perform(get("/api/stories").param("q", "dragon")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[?(@.title=='Space Station')]").isEmpty());
    }

    /** Percent and underscore in the search text are not wildcards. */
    @Test
    void treatsWildcardCharactersAsPlainText() throws Exception {
        saveTagged(alice, "100% True", "x");
        saveTagged(alice, "Other", "y");

        mockMvc.perform(get("/api/stories").param("q", "%")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].title").value("100% True"));
        mockMvc.perform(get("/api/stories").param("q", "_")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    /** A story with no description can still be found by its title. */
    @Test
    void findsStoryWithoutDescriptionByTitle() throws Exception {
        saveTagged(alice, "Bare Bones", null);

        mockMvc.perform(get("/api/stories").param("q", "bare")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    /** Filtering by one tag returns only stories that have it. */
    @Test
    void filtersByOneTag() throws Exception {
        saveTagged(alice, "A", "a", "fantasy", "horror");
        saveTagged(bob, "B", "b", "mystery");
        saveTagged(bob, "C", "c");

        mockMvc.perform(get("/api/stories").param("tags", "fantasy")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].title").value("A"));
    }

    /** With several tags a story must have all of them, and tag case does not matter. */
    @Test
    void requiresAllGivenTags() throws Exception {
        saveTagged(alice, "Both", "a", "fantasy", "horror");
        saveTagged(bob, "OnlyFantasy", "b", "fantasy");

        mockMvc.perform(get("/api/stories").param("tags", "Fantasy", "horror")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].title").value("Both"));
        mockMvc.perform(get("/api/stories").param("tags", "fantasy,horror")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    /** Text and tags together both have to match, and they work with paging. */
    @Test
    void combinesTextTagsAndPaging() throws Exception {
        saveTagged(alice, "Dragon One", "a", "fantasy");
        saveTagged(alice, "Dragon Two", "b", "fantasy");
        saveTagged(alice, "Dragon Three", "c", "horror");
        saveTagged(bob, "Castle", "d", "fantasy");

        mockMvc.perform(get("/api/stories").param("q", "dragon").param("tags", "fantasy")
                        .param("size", "1").param("page", "1")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].title").value("Dragon One"));
    }

    /** A search with no matches, or with an unknown tag, returns an empty page. */
    @Test
    void returnsNothingWhenNothingMatches() throws Exception {
        saveTagged(alice, "A", "a", "fantasy");

        mockMvc.perform(get("/api/stories").param("q", "zzz")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.items.length()").value(0))
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(get("/api/stories").param("tags", "nope")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    /** Hidden stories stay hidden even when they match the text and tags. */
    @Test
    void searchNeverReturnsHiddenStories() throws Exception {
        Story hidden = saveStory(alice, "Dragon Hidden", StoryStatus.DRAFT,
                StoryVisibility.PUBLIC);
        hidden.setTags(Set.of(tags.save(new Tag("fantasy"))));
        saveStory(alice, "Dragon Private", StoryStatus.PUBLISHED, StoryVisibility.PRIVATE);
        stories.flush();

        mockMvc.perform(get("/api/stories").param("q", "dragon").param("tags", "fantasy")
                        .with(TestJwt.asUser(alice.getId())))
                .andExpect(jsonPath("$.totalElements").value(0));
    }
}
