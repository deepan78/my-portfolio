
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
} from "./supabase-config.js";

/* =========================================================
   1. INITIALIZATION
========================================================= */

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = (id) => document.getElementById(id);

const state = {
  personal: {},
  skills: [],
  projects: [],
  education: [],
  experience: [],
  certifications: [],
  contact: {},
  resume: {},
  publication: {
    personal: false,
    skills: false,
    contact: false,
    resume: false
  }
};

const STORAGE_BUCKET = "portfolio-public";

function setMessage(id, message, isError = false) {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.classList.toggle("error", isError);
}

function setDashboardMessage(message, isError = false) {
  const element = $("dashboard-message");
  if (!element) return;

  element.textContent = message;
  element.classList.toggle("error", isError);
}

function clearMessage(id) {
  setMessage(id, "");
}

function safeUrl(value) {
  if (!value) return "";

  try {
    const url = new URL(value);

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return "";
    }

    return url.href;
  } catch {
    return "";
  }
}

function splitList(value) {
  return value
    ? value.split(",").map(item => item.trim()).filter(Boolean)
    : [];
}

function formatDate(value) {
  if (!value) return "Not specified";

  return new Date(value + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function formatDateTime(value) {
  if (!value) return "Not available";

  return new Date(value).toLocaleString("en-IN");
}

function setButtonLoading(buttonId, loading, loadingText = "Please wait...") {
  const button = $(buttonId);
  if (!button) return;

  if (loading) {
    button.dataset.originalText = button.textContent;
    button.textContent = loadingText;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
  }
}

function createElement(tag, className = "", text = "") {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined && text !== null) {
    element.textContent = String(text);
  }

  return element;
}

function createActionButton(label, action, className = "") {
  const button = createElement("button", className, label);
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

function showPublicationStatus(elementId, published) {
  const element = $(elementId);
  if (!element) return;

  element.textContent = published ? "Published" : "Unpublished";
  element.classList.toggle("published", published);
  element.classList.toggle("unpublished", !published);
}

/* =========================================================
   2. AUTHENTICATION
========================================================= */

async function verifyAdmin() {
  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!sessionData.session) {
      window.location.href = "./index.html";
      return false;
    }

    const { data: isAdmin, error: adminError } =
      await supabase.rpc("is_portfolio_admin");

    if (adminError) throw adminError;

    if (!isAdmin) {
      await supabase.auth.signOut();
      window.location.href = "./index.html";
      return false;
    }

    return true;
  } catch (error) {
    console.error("Admin authentication error:", error);
    setDashboardMessage(
      "Could not verify administrator access: " + error.message,
      true
    );
    return false;
  }
}

async function logout() {
  const confirmed = window.confirm("Are you sure you want to log out?");
  if (!confirmed) return;

  const { error } = await supabase.auth.signOut();

  if (error) {
    setDashboardMessage("Logout failed: " + error.message, true);
    return;
  }

  window.location.href = "./index.html";
}

/* =========================================================
   3. SITE CONTENT HELPERS
========================================================= */

async function getSiteContent(sectionKey) {
  const { data, error } = await supabase
    .from("site_content")
    .select("section_key,content,is_published,updated_at")
    .eq("section_key", sectionKey)
    .maybeSingle();

  if (error) throw error;

  return data;
}

async function saveSiteContent(sectionKey, content, published) {
  const { error } = await supabase
    .from("site_content")
    .upsert(
      {
        section_key: sectionKey,
        content,
        is_published: published
      },
      {
        onConflict: "section_key"
      }
    );

  if (error) throw error;
}

async function toggleSitePublication(sectionKey, statusKey, messageId, statusId) {
  try {
    const current = state.publication[statusKey];
    const next = !current;

    const row = await getSiteContent(sectionKey);

    if (!row) {
      setMessage(
        messageId,
        "Save this section before publishing it.",
        true
      );
      return;
    }

    await saveSiteContent(
      sectionKey,
      row.content || {},
      next
    );

    state.publication[statusKey] = next;

    showPublicationStatus(statusId, next);
    setMessage(
      messageId,
      next ? "Section published successfully." : "Section unpublished."
    );

    await refreshOverview();
  } catch (error) {
    console.error(error);
    setMessage(messageId, error.message, true);
  }
}

/* =========================================================
   4. PERSONAL PROFILE
========================================================= */

async function loadPersonal() {
  try {
    const row = await getSiteContent("personal");

    if (!row) {
      state.personal = {};
      state.publication.personal = false;
      showPublicationStatus("personal-publish-status", false);
      return;
    }

    state.personal = row.content || {};
    state.publication.personal = Boolean(row.is_published);

    $("full-name").value = state.personal.full_name || "";
    $("professional-title").value =
      state.personal.professional_title || "";
    $("introduction").value = state.personal.introduction || "";
    $("biography").value = state.personal.biography || "";

    showPublicationStatus(
      "personal-publish-status",
      state.publication.personal
    );

    displayProfileImage(state.personal.profile_image_url);
  } catch (error) {
    console.error("Personal profile loading error:", error);
    setMessage("personal-message", error.message, true);
  }
}

async function savePersonal(event) {
  event.preventDefault();

  try {
    setButtonLoading("save-personal-button", true, "Saving...");

    const row = await getSiteContent("personal");
    const existing = row?.content || {};

    const content = {
      ...existing,
      full_name: $("full-name").value.trim(),
      professional_title: $("professional-title").value.trim(),
      introduction: $("introduction").value.trim(),
      biography: $("biography").value.trim()
    };

    await saveSiteContent(
      "personal",
      content,
      row?.is_published ?? state.publication.personal
    );

    state.personal = content;
    state.publication.personal =
      row?.is_published ?? state.publication.personal;

    setMessage("personal-message", "Profile saved successfully.");
    await refreshOverview();
  } catch (error) {
    console.error(error);
    setMessage("personal-message", error.message, true);
  } finally {
    setButtonLoading("save-personal-button", false);
  }
}

function displayProfileImage(url) {
  const image = $("profile-image-preview");
  const empty = $("profile-image-empty");

  if (!image || !empty) return;

  if (!url) {
    image.hidden = true;
    image.removeAttribute("src");
    empty.hidden = false;
    return;
  }

  image.src = url;
  image.onload = () => {
    image.hidden = false;
    empty.hidden = true;
  };

  image.onerror = () => {
    image.hidden = true;
    empty.hidden = false;
  };
}

function getFileExtension(fileName) {
  return fileName.split(".").pop().toLowerCase();
}

async function uploadProfileImage() {
  const file = $("profile-image-file").files[0];

  if (!file) {
    setMessage("profile-image-message", "Choose an image first.", true);
    return;
  }

  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (!allowedTypes.includes(file.type)) {
    setMessage(
      "profile-image-message",
      "Only JPG, PNG and WebP images are allowed.",
      true
    );
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    setMessage(
      "profile-image-message",
      "Image size must be less than 5 MB.",
      true
    );
    return;
  }

  try {
    setButtonLoading("upload-profile-image-button", true, "Uploading...");

    const oldPath = state.personal.profile_image_path || "";

    const extension = getFileExtension(file.name);
    const path = `profile/profile-${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type
      });

    if (uploadError) throw uploadError;

    const { data: publicData } = supabase.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(path);

    const content = {
      ...(state.personal || {}),
      full_name: $("full-name").value.trim(),
      professional_title: $("professional-title").value.trim(),
      introduction: $("introduction").value.trim(),
      biography: $("biography").value.trim(),
      profile_image_url: publicData.publicUrl,
      profile_image_path: path
    };

    try {
      const row = await getSiteContent("personal");

      await saveSiteContent(
        "personal",
        content,
        row?.is_published ?? state.publication.personal
      );

      state.personal = content;
      displayProfileImage(publicData.publicUrl);

      if (oldPath) {
        const { error: removeError } = await supabase.storage
          .from(STORAGE_BUCKET)
          .remove([oldPath]);

        if (removeError) {
          console.warn("Old profile image could not be removed:", removeError);
        }
      }

      $("profile-image-file").value = "";
      setMessage(
        "profile-image-message",
        "Profile image uploaded successfully."
      );

      await refreshOverview();
    } catch (databaseError) {
      await supabase.storage.from(STORAGE_BUCKET).remove([path]);
      throw databaseError;
    }
  } catch (error) {
    console.error(error);
    setMessage("profile-image-message", error.message, true);
  } finally {
    setButtonLoading("upload-profile-image-button", false);
  }
}

async function removeProfileImage() {
  const path = state.personal.profile_image_path;

  if (!path) {
    setMessage("profile-image-message", "No uploaded image to remove.", true);
    return;
  }

  if (!window.confirm("Remove your profile image?")) return;

  try {
    const row = await getSiteContent("personal");

    const content = {
      ...(row?.content || {}),
      profile_image_url: "",
      profile_image_path: ""
    };

    await saveSiteContent(
      "personal",
      content,
      row?.is_published ?? state.publication.personal
    );

    state.personal = content;
    displayProfileImage("");

    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .remove([path]);

    if (error) {
      console.warn("Image metadata removed, but storage cleanup failed:", error);
      setMessage(
        "profile-image-message",
        "Image removed from the website. Storage cleanup needs attention.",
        true
      );
    } else {
      setMessage("profile-image-message", "Profile image removed.");
    }
  } catch (error) {
    console.error(error);
    setMessage("profile-image-message", error.message, true);
  }
}

/* =========================================================
   5. SKILLS
========================================================= */

async function loadSkills() {
  try {
    const row = await getSiteContent("skills");

    state.skills = Array.isArray(row?.content?.skills)
      ? row.content.skills.map(skill => ({
          category: skill.category || "Other",
          name: skill.name || ""
        }))
      : [];

    state.publication.skills = Boolean(row?.is_published);

    renderSkills();

    showPublicationStatus(
      "skills-publish-status",
      state.publication.skills
    );
  } catch (error) {
    console.error(error);
    setMessage("skills-message", error.message, true);
  }
}

function renderSkills() {
  const wrapper = $("skills-list");
  wrapper.replaceChildren();

  if (!state.skills.length) {
    wrapper.append(
      createElement("p", "muted", "No skills added yet.")
    );
    return;
  }

  state.skills.forEach((skill, index) => {
    const row = createElement("div", "admin-skill-row");

    const category = document.createElement("select");

    [
      "Programming",
      "Data Analytics",
      "AI & Machine Learning",
      "Generative AI",
      "Tools & Platforms",
      "Soft Skills",
      "Other"
    ].forEach(name => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      category.append(option);
    });

    category.value = skill.category;

    category.addEventListener("change", () => {
      state.skills[index].category = category.value;
    });

    const name = document.createElement("input");
    name.type = "text";
    name.maxLength = 100;
    name.value = skill.name;
    name.placeholder = "Skill name";

    name.addEventListener("input", () => {
      state.skills[index].name = name.value;
    });

    const remove = createActionButton(
      "Remove",
      () => {
        state.skills.splice(index, 1);
        renderSkills();
      },
      "admin-button danger-outline"
    );

    row.append(category, name, remove);
    wrapper.append(row);
  });
}

function addSkill(event) {
  event.preventDefault();

  const category = $("skill-category").value;
  const name = $("skill-name").value.trim();

  if (!category || !name) return;

  const duplicate = state.skills.some(
    skill => skill.name.toLowerCase() === name.toLowerCase()
  );

  if (duplicate) {
    setMessage("skills-message", "This skill already exists.", true);
    return;
  }

  state.skills.push({ category, name });

  $("skill-name").value = "";
  renderSkills();

  setMessage("skills-message", "Skill added. Remember to save.");
}

async function saveSkills(event) {
  event.preventDefault();

  try {
    setButtonLoading("save-skills-button", true, "Saving...");

    const row = await getSiteContent("skills");

    const content = {
      ...(row?.content || {}),
      skills: state.skills
        .map(skill => ({
          category: skill.category.trim(),
          name: skill.name.trim()
        }))
        .filter(skill => skill.name)
    };

    await saveSiteContent(
      "skills",
      content,
      row?.is_published ?? state.publication.skills
    );

    state.skills = content.skills;

    setMessage("skills-message", "Skills saved successfully.");
    renderSkills();

    await refreshOverview();
  } catch (error) {
    console.error(error);
    setMessage("skills-message", error.message, true);
  } finally {
    setButtonLoading("save-skills-button", false);
  }
}

/* =========================================================
   6. GENERIC RECORD HELPERS
========================================================= */

async function loadRecords(table) {
  const { data, error } = await supabase
    .from(table)
    .select("*")
    .order("display_order", { ascending: true });

  if (error) throw error;

  return data || [];
}

function statusBadge(published) {
  return createElement(
    "span",
    published ? "project-status published" : "project-status",
    published ? "PUBLISHED" : "UNPUBLISHED"
  );
}

function createRecordActions({
  onEdit,
  onToggle,
  onDelete,
  published
}) {
  const actions = createElement("div", "project-admin-actions");

  actions.append(
    createActionButton("Edit", onEdit),
    createActionButton(
      published ? "Unpublish" : "Publish",
      onToggle
    ),
    createActionButton(
      "Delete",
      onDelete,
      "delete-button"
    )
  );

  return actions;
}

function recordCard(title, subtitle, description, published) {
  const card = createElement("article", "admin-record-card");

  card.append(
    createElement("h4", "", title || "Untitled"),
    createElement("p", "", subtitle || ""),
    statusBadge(published)
  );

  if (description) {
    card.append(createElement("p", "", description));
  }

  return card;
}

async function updateRecordPublication(table, record, reloadFunction) {
  try {
    const { error } = await supabase
      .from(table)
      .update({ is_published: !record.is_published })
      .eq("id", record.id);

    if (error) throw error;

    await reloadFunction();
    await refreshOverview();

    setDashboardMessage(
      record.is_published
        ? "Record unpublished."
        : "Record published."
    );
  } catch (error) {
    console.error(error);
    setDashboardMessage(error.message, true);
  }
}

async function deleteRecord(table, record, reloadFunction) {
  if (!window.confirm("Are you sure you want to delete this record?")) {
    return;
  }

  try {
    const { error } = await supabase
      .from(table)
      .delete()
      .eq("id", record.id);

    if (error) throw error;

    await reloadFunction();
    await refreshOverview();

    setDashboardMessage("Record deleted successfully.");
  } catch (error) {
    console.error(error);
    setDashboardMessage(error.message, true);
  }
}

/* =========================================================
   7. PROJECTS
========================================================= */

async function loadProjects() {
  try {
    state.projects = await loadRecords("projects");

    $("project-count").textContent =
      `${state.projects.length} projects`;

    renderProjects();
  } catch (error) {
    console.error(error);
    setMessage("project-message", error.message, true);
  }
}

function renderProjects() {
  const wrapper = $("admin-project-list");
  wrapper.replaceChildren();

  if (!state.projects.length) {
    wrapper.append(
      createElement("p", "muted", "No projects have been added.")
    );
    return;
  }

  state.projects.forEach(project => {
    const card = recordCard(
      project.title,
      project.category,
      project.summary,
      project.is_published
    );

    if (Array.isArray(project.technologies)) {
      card.append(
        createElement(
          "p",
          "",
          "Technologies: " + project.technologies.join(", ")
        )
      );
    }

    card.append(
      createRecordActions({
        published: project.is_published,
        onEdit: () => editProject(project),
        onToggle: () =>
          updateRecordPublication("projects", project, loadProjects),
        onDelete: () =>
          deleteRecord("projects", project, loadProjects)
      })
    );

    wrapper.append(card);
  });
}

function editProject(project) {
  $("project-id").value = project.id;
  $("project-title").value = project.title || "";
  $("project-category").value = project.category || "";
  $("project-summary").value = project.summary || "";

  $("project-description").value =
    typeof project.details === "string"
      ? project.details
      : project.details?.description || "";

  $("project-technologies").value =
    Array.isArray(project.technologies)
      ? project.technologies.join(", ")
      : "";

  $("project-repo-url").value = project.repo_url || "";
  $("project-demo-url").value = project.demo_url || "";
  $("project-image-url").value = project.image_url || "";
  $("project-display-order").value = project.display_order ?? 0;

  $("project-form-heading").textContent = "Edit project";
  $("save-project-button").textContent = "Update project";
  $("cancel-project-edit-button").hidden = false;

  $("project-form").scrollIntoView({ behavior: "smooth" });
}

function resetProjectForm() {
  $("project-form").reset();
  $("project-id").value = "";
  $("project-display-order").value = 0;
  $("project-form-heading").textContent = "Add a new project";
  $("save-project-button").textContent = "Save project";
  $("cancel-project-edit-button").hidden = true;
}

async function saveProject(event) {
  event.preventDefault();

  try {
    setButtonLoading("save-project-button", true, "Saving...");

    const id = $("project-id").value;

    const repo = $("project-repo-url").value.trim();
    const demo = $("project-demo-url").value.trim();
    const image = $("project-image-url").value.trim();

    if (repo && !safeUrl(repo)) throw new Error("Invalid GitHub URL.");
    if (demo && !safeUrl(demo)) throw new Error("Invalid demo URL.");
    if (image && !safeUrl(image)) throw new Error("Invalid image URL.");

    const payload = {
      title: $("project-title").value.trim(),
      category: $("project-category").value,
      summary: $("project-summary").value.trim(),
      details: {
        description: $("project-description").value.trim()
      },
      technologies: splitList($("project-technologies").value),
      repo_url: repo,
      demo_url: demo,
      image_url: image,
      display_order: Number($("project-display-order").value) || 0
    };

    if (id) {
      const { error } = await supabase
        .from("projects")
        .update(payload)
        .eq("id", id);

      if (error) throw error;
    } else {
      const { error } = await supabase
        .from("projects")
        .insert({
          ...payload,
          is_published: false
        });

      if (error) throw error;
    }

    resetProjectForm();
    setMessage("project-message", "Project saved successfully.");

    await loadProjects();
    await refreshOverview();
  } catch (error) {
    console.error(error);
    setMessage("project-message", error.message, true);
  } finally {
    setButtonLoading("save-project-button", false);
  }
}

/* =========================================================
   8. EDUCATION
========================================================= */

async function loadEducation() {
  try {
    state.education = await loadRecords("education");

    $("education-count").textContent =
      `${state.education.length} records`;

    renderEducation();
  } catch (error) {
    console.error(error);
    setMessage("education-message", error.message, true);
  }
}

function renderEducation() {
  const wrapper = $("admin-education-list");
  wrapper.replaceChildren();

  if (!state.education.length) {
    wrapper.append(
      createElement("p", "muted", "No education records added.")
    );
    return;
  }

  state.education.forEach(record => {
    const card = recordCard(
      record.qualification,
      record.institution,
      record.description,
      record.is_published
    );

    card.append(
      createElement(
        "p",
        "",
        `${formatDate(record.start_date)} — ${formatDate(record.end_date)}`
      )
    );

    card.append(
      createRecordActions({
        published: record.is_published,
        onEdit: () => editEducation(record),
        onToggle: () =>
          updateRecordPublication("education", record, loadEducation),
        onDelete: () =>
          deleteRecord("education", record, loadEducation)
      })
    );

    wrapper.append(card);
  });
}

function editEducation(record) {
  $("education-id").value = record.id;
  $("education-qualification").value = record.qualification || "";
  $("education-institution").value = record.institution || "";
  $("education-start-date").value = record.start_date || "";
  $("education-end-date").value = record.end_date || "";
  $("education-description").value = record.description || "";
  $("education-display-order").value = record.display_order ?? 0;

  $("education-form-heading").textContent = "Edit education";
  $("save-education-button").textContent = "Update education";
  $("cancel-education-edit-button").hidden = false;

  $("education-form").scrollIntoView({ behavior: "smooth" });
}

function resetEducationForm() {
  $("education-form").reset();
  $("education-id").value = "";
  $("education-display-order").value = 0;
  $("education-form-heading").textContent = "Add education";
  $("save-education-button").textContent = "Save education";
  $("cancel-education-edit-button").hidden = true;
}

async function saveEducation(event) {
  event.preventDefault();

  try {
    setButtonLoading("save-education-button", true, "Saving...");

    const id = $("education-id").value;

    const payload = {
      qualification: $("education-qualification").value.trim(),
      institution: $("education-institution").value.trim(),
      start_date: $("education-start-date").value || null,
      end_date: $("education-end-date").value || null,
      description: $("education-description").value.trim(),
      display_order: Number($("education-display-order").value) || 0
    };

    if (
      payload.start_date &&
      payload.end_date &&
      payload.end_date < payload.start_date
    ) {
      throw new Error("End date cannot be before start date.");
    }

    if (id) {
      const { error } = await supabase
        .from("education")
        .update(payload)
        .eq("id", id);

      if (error) throw error;
    } else {
      const { error } = await supabase
        .from("education")
        .insert({
          ...payload,
          is_published: false
        });

      if (error) throw error;
    }

    resetEducationForm();
    setMessage("education-message", "Education saved successfully.");

    await loadEducation();
    await refreshOverview();
  } catch (error) {
    console.error(error);
    setMessage("education-message", error.message, true);
  } finally {
    setButtonLoading("save-education-button", false);
  }
}

/* =========================================================
   9. EXPERIENCE
========================================================= */

async function loadExperience() {
  try {
    state.experience = await loadRecords("experience");

    $("experience-count").textContent =
      `${state.experience.length} records`;

    renderExperience();
  } catch (error) {
    console.error(error);
    setMessage("experience-message", error.message, true);
  }
}

function renderExperience() {
  const wrapper = $("admin-experience-list");
  wrapper.replaceChildren();

  if (!state.experience.length) {
    wrapper.append(
      createElement("p", "muted", "No experience records added.")
    );
    return;
  }

  state.experience.forEach(record => {
    const card = recordCard(
      record.job_title,
      record.organization,
      typeof record.description === "string"
        ? record.description
        : record.description?.text || "",
      record.is_published
    );

    card.append(
      createElement(
        "p",
        "",
        `${formatDate(record.start_date)} — ${
          record.is_current ? "Present" : formatDate(record.end_date)
        }`
      )
    );

    card.append(
      createElement(
        "p",
        "",
        "Type: " + (record.employment_type || "Not specified")
      )
    );

    card.append(
      createRecordActions({
        published: record.is_published,
        onEdit: () => editExperience(record),
        onToggle: () =>
          updateRecordPublication("experience", record, loadExperience),
        onDelete: () =>
          deleteRecord("experience", record, loadExperience)
      })
    );

    wrapper.append(card);
  });
}

function editExperience(record) {
  $("experience-id").value = record.id;
  $("experience-job-title").value = record.job_title || "";
  $("experience-organization").value = record.organization || "";
  $("experience-employment-type").value =
    record.employment_type || "internship";

  $("experience-start-date").value = record.start_date || "";
  $("experience-end-date").value = record.end_date || "";
  $("experience-is-current").checked = Boolean(record.is_current);

  $("experience-description").value =
    typeof record.description === "string"
      ? record.description
      : record.description?.text || "";

  $("experience-technologies").value =
    Array.isArray(record.technologies)
      ? record.technologies.join(", ")
      : "";

  $("experience-display-order").value = record.display_order ?? 0;

  $("experience-form-heading").textContent = "Edit experience";
  $("save-experience-button").textContent = "Update experience";
  $("cancel-experience-edit-button").hidden = false;

  $("experience-form").scrollIntoView({ behavior: "smooth" });
}

function resetExperienceForm() {
  $("experience-form").reset();
  $("experience-id").value = "";
  $("experience-display-order").value = 0;
  $("experience-form-heading").textContent = "Add experience";
  $("save-experience-button").textContent = "Save experience";
  $("cancel-experience-edit-button").hidden = true;
}

async function saveExperience(event) {
  event.preventDefault();

  try {
    setButtonLoading("save-experience-button", true, "Saving...");

    const id = $("experience-id").value;
    const isCurrent = $("experience-is-current").checked;

    const payload = {
      job_title: $("experience-job-title").value.trim(),
      organization: $("experience-organization").value.trim(),
      employment_type: $("experience-employment-type").value,
      start_date: $("experience-start-date").value || null,
      end_date: isCurrent
        ? null
        : $("experience-end-date").value || null,
      is_current: isCurrent,
      description: {
        text: $("experience-description").value.trim()
      },
      technologies: splitList($("experience-technologies").value),
      display_order: Number($("experience-display-order").value) || 0
    };

    if (
      payload.start_date &&
      payload.end_date &&
      payload.end_date < payload.start_date
    ) {
      throw new Error("End date cannot be before start date.");
    }

    if (id) {
      const { error } = await supabase
        .from("experience")
        .update(payload)
        .eq("id", id);

      if (error) throw error;
    } else {
      const { error } = await supabase
        .from("experience")
        .insert({
          ...payload,
          is_published: false
        });

      if (error) throw error;
    }

    resetExperienceForm();
    setMessage("experience-message", "Experience saved successfully.");

    await loadExperience();
    await refreshOverview();
  } catch (error) {
    console.error(error);
    setMessage("experience-message", error.message, true);
  } finally {
    setButtonLoading("save-experience-button", false);
  }
}

/* =========================================================
   10. CERTIFICATIONS
========================================================= */

async function loadCertifications() {
  try {
    state.certifications = await loadRecords("certifications");

    $("certification-count").textContent =
      `${state.certifications.length} records`;

    renderCertifications();
  } catch (error) {
    console.error(error);
    setMessage("certification-message", error.message, true);
  }
}

function renderCertifications() {
  const wrapper = $("admin-certification-list");
  wrapper.replaceChildren();

  if (!state.certifications.length) {
    wrapper.append(
      createElement("p", "muted", "No certifications added.")
    );
    return;
  }

  state.certifications.forEach(record => {
    const card = recordCard(
      record.title,
      record.issuer,
      record.description,
      record.is_published
    );

    card.append(
      createElement("p", "", "Issue date: " + formatDate(record.issue_date))
    );

    if (record.credential_url) {
      const url = safeUrl(record.credential_url);

      if (url) {
        const anchor = createElement("a", "admin-button secondary", "View credential ↗");
        anchor.href = url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        card.append(anchor);
      }
    }

    card.append(
      createRecordActions({
        published: record.is_published,
        onEdit: () => editCertification(record),
        onToggle: () =>
          updateRecordPublication(
            "certifications",
            record,
            loadCertifications
          ),
        onDelete: () =>
          deleteRecord(
            "certifications",
            record,
            loadCertifications
          )
      })
    );

    wrapper.append(card);
  });
}

function editCertification(record) {
  $("certification-id").value = record.id;
  $("certification-title").value = record.title || "";
  $("certification-issuer").value = record.issuer || "";
  $("certification-issue-date").value = record.issue_date || "";
  $("certification-credential-url").value =
    record.credential_url || "";
  $("certification-description").value = record.description || "";
  $("certification-display-order").value = record.display_order ?? 0;

  $("certification-form-heading").textContent = "Edit certification";
  $("save-certification-button").textContent = "Update certification";
  $("cancel-certification-edit-button").hidden = false;

  $("certification-form").scrollIntoView({ behavior: "smooth" });
}

function resetCertificationForm() {
  $("certification-form").reset();
  $("certification-id").value = "";
  $("certification-display-order").value = 0;
  $("certification-form-heading").textContent = "Add certification";
  $("save-certification-button").textContent = "Save certification";
  $("cancel-certification-edit-button").hidden = true;
}

async function saveCertification(event) {
  event.preventDefault();

  try {
    setButtonLoading(
      "save-certification-button",
      true,
      "Saving..."
    );

    const id = $("certification-id").value;
    const credentialUrl = $("certification-credential-url").value.trim();

    if (credentialUrl && !safeUrl(credentialUrl)) {
      throw new Error("Please enter a valid credential URL.");
    }

    const payload = {
      title: $("certification-title").value.trim(),
      issuer: $("certification-issuer").value.trim() || null,
      issue_date: $("certification-issue-date").value || null,
      credential_url: credentialUrl || null,
      description: $("certification-description").value.trim() || null,
      display_order: Number($("certification-display-order").value) || 0
    };

    if (id) {
      const { error } = await supabase
        .from("certifications")
        .update(payload)
        .eq("id", id);

      if (error) throw error;
    } else {
      const { error } = await supabase
        .from("certifications")
        .insert({
          ...payload,
          is_published: false
        });

      if (error) throw error;
    }

    resetCertificationForm();
    setMessage(
      "certification-message",
      "Certification saved successfully."
    );

    await loadCertifications();
    await refreshOverview();
  } catch (error) {
    console.error(error);
    setMessage("certification-message", error.message, true);
  } finally {
    setButtonLoading("save-certification-button", false);
  }
}

/* =========================================================
   11. CONTACT DETAILS
========================================================= */

async function loadContact() {
  try {
    const row = await getSiteContent("contact");

    state.contact = row?.content || {};
    state.publication.contact = Boolean(row?.is_published);

    $("contact-phone").value = state.contact.phone || "";
    $("contact-email").value = state.contact.email || "";
    $("contact-linkedin").value = state.contact.linkedin || "";
    $("contact-github").value = state.contact.github || "";
    $("contact-website").value = state.contact.website || "";
    $("contact-location").value = state.contact.location || "";

    showPublicationStatus(
      "contact-publish-status",
      state.publication.contact
    );
  } catch (error) {
    console.error(error);
    setMessage("contact-message", error.message, true);
  }
}

async function saveContact(event) {
  event.preventDefault();

  try {
    setButtonLoading("save-contact-button", true, "Saving...");

    const row = await getSiteContent("contact");

    const linkedin = $("contact-linkedin").value.trim();
    const github = $("contact-github").value.trim();
    const website = $("contact-website").value.trim();

    if (linkedin && !safeUrl(linkedin)) {
      throw new Error("Invalid LinkedIn URL.");
    }

    if (github && !safeUrl(github)) {
      throw new Error("Invalid GitHub URL.");
    }

    if (website && !safeUrl(website)) {
      throw new Error("Invalid website URL.");
    }

    const email = $("contact-email").value.trim();

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Please enter a valid email address.");
    }

    const content = {
      ...(row?.content || {}),
      phone: $("contact-phone").value.trim(),
      email,
      linkedin,
      github,
      website,
      location: $("contact-location").value.trim()
    };

    await saveSiteContent(
      "contact",
      content,
      row?.is_published ?? state.publication.contact
    );

    state.contact = content;
    state.publication.contact =
      row?.is_published ?? state.publication.contact;

    setMessage("contact-message", "Contact details saved.");

    await refreshOverview();
  } catch (error) {
    console.error(error);
    setMessage("contact-message", error.message, true);
  } finally {
    setButtonLoading("save-contact-button", false);
  }
}

/* =========================================================
   12. RESUME MANAGEMENT
========================================================= */

async function loadResume() {
  try {
    const row = await getSiteContent("resume");

    state.resume = row?.content || {};
    state.publication.resume = Boolean(row?.is_published);

    showPublicationStatus(
      "resume-publish-status",
      state.publication.resume
    );

    displayResume();
  } catch (error) {
    console.error(error);
    setMessage("resume-message", error.message, true);
  }
}

function displayResume() {
  const hasResume = Boolean(state.resume.url);

  $("admin-resume-empty").hidden = hasResume;
  $("admin-resume-details").hidden = !hasResume;

  if (!hasResume) return;

  const url = safeUrl(state.resume.url);

  if (!url) {
    $("admin-resume-empty").hidden = false;
    $("admin-resume-details").hidden = true;
    return;
  }

  $("admin-resume-filename").textContent =
    state.resume.file_name || "Resume.pdf";

  $("admin-resume-uploaded-at").textContent =
    formatDateTime(state.resume.uploaded_at);

  $("admin-resume-open").href = url;
  $("admin-resume-preview").src = url + "#toolbar=0&navpanes=0";
}

async function uploadResume() {
  const file = $("resume-file").files[0];

  if (!file) {
    setMessage("resume-message", "Choose a PDF file first.", true);
    return;
  }

  if (
    file.type !== "application/pdf" &&
    !file.name.toLowerCase().endsWith(".pdf")
  ) {
    setMessage("resume-message", "Only PDF files are accepted.", true);
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    setMessage("resume-message", "Maximum PDF size is 10 MB.", true);
    return;
  }

  try {
    setButtonLoading("upload-resume-button", true, "Uploading...");

    const oldPath = state.resume.path || "";
    const path = `resume/resume-${Date.now()}.pdf`;

    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: "application/pdf"
      });

    if (uploadError) throw uploadError;

    const { data: publicData } = supabase.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(path);

    const content = {
      path,
      url: publicData.publicUrl,
      file_name: file.name,
      uploaded_at: new Date().toISOString()
    };

    try {
      const row = await getSiteContent("resume");

      await saveSiteContent(
        "resume",
        content,
        row?.is_published ?? state.publication.resume
      );

      state.resume = content;
      state.publication.resume =
        row?.is_published ?? state.publication.resume;

      displayResume();
      $("resume-file").value = "";

      setMessage("resume-message", "Resume uploaded successfully.");

      if (oldPath) {
        const { error: cleanupError } = await supabase.storage
          .from(STORAGE_BUCKET)
          .remove([oldPath]);

        if (cleanupError) {
          console.warn("Old resume cleanup failed:", cleanupError);
        }
      }

      showPublicationStatus(
        "resume-publish-status",
        state.publication.resume
      );

      await refreshOverview();
    } catch (databaseError) {
      await supabase.storage.from(STORAGE_BUCKET).remove([path]);
      throw databaseError;
    }
  } catch (error) {
    console.error(error);
    setMessage("resume-message", error.message, true);
  } finally {
    setButtonLoading("upload-resume-button", false);
  }
}

async function removeResume() {
  if (!state.resume.path) {
    setMessage("resume-message", "No resume is uploaded.", true);
    return;
  }

  if (!window.confirm("Are you sure you want to remove the resume?")) {
    return;
  }

  try {
    const oldPath = state.resume.path;
    const row = await getSiteContent("resume");

    await saveSiteContent(
      "resume",
      {},
      row?.is_published ?? state.publication.resume
    );

    state.resume = {};
    displayResume();

    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .remove([oldPath]);

    if (error) {
      console.warn("Resume metadata removed, storage cleanup failed:", error);
      setMessage(
        "resume-message",
        "Resume removed from the website. Storage cleanup needs attention.",
        true
      );
    } else {
      setMessage("resume-message", "Resume removed successfully.");
    }

    await refreshOverview();
  } catch (error) {
    console.error(error);
    setMessage("resume-message", error.message, true);
  }
}

/* =========================================================
   13. OVERVIEW STATISTICS
========================================================= */

async function getTableCounts(table) {
  const { count, error } = await supabase
    .from(table)
    .select("*", { count: "exact", head: true });

  if (error) throw error;

  const { count: publishedCount, error: publishedError } = await supabase
    .from(table)
    .select("*", { count: "exact", head: true })
    .eq("is_published", true);

  if (publishedError) throw publishedError;

  return {
    total: count || 0,
    published: publishedCount || 0
  };
}

function updateStat(totalId, publishedId, data) {
  $(totalId).textContent = data.total;
  $(publishedId).textContent =
    `${data.published} published`;
}

async function refreshOverview() {
  try {
    const [projects, experience, education, certifications, skillsRow] =
      await Promise.all([
        getTableCounts("projects"),
        getTableCounts("experience"),
        getTableCounts("education"),
        getTableCounts("certifications"),
        getSiteContent("skills")
      ]);

    updateStat("stat-projects", "stat-projects-published", projects);
    updateStat("stat-experience", "stat-experience-published", experience);
    updateStat("stat-education", "stat-education-published", education);
    updateStat(
      "stat-certifications",
      "stat-certifications-published",
      certifications
    );

    const skillCount = Array.isArray(skillsRow?.content?.skills)
      ? skillsRow.content.skills.length
      : 0;

    $("stat-skills").textContent = skillCount;

    renderOverviewPublicationList({
      projects,
      experience,
      education,
      certifications,
      personal: state.publication.personal,
      skills: state.publication.skills,
      contact: state.publication.contact,
      resume: state.publication.resume
    });
  } catch (error) {
    console.error("Overview statistics error:", error);
    setDashboardMessage(
      "Some dashboard statistics could not be loaded: " + error.message,
      true
    );
  }
}

function renderOverviewPublicationList(data) {
  const wrapper = $("overview-publication-list");
  wrapper.replaceChildren();

  const items = [
    ["Projects", data.projects.published, data.projects.total],
    ["Experience", data.experience.published, data.experience.total],
    ["Education", data.education.published, data.education.total],
    ["Certifications", data.certifications.published, data.certifications.total],
    ["Personal profile", data.personal ? 1 : 0, 1],
    ["Skills", data.skills ? 1 : 0, 1],
    ["Contact", data.contact ? 1 : 0, 1],
    ["Resume", data.resume ? 1 : 0, 1]
  ];

  items.forEach(([name, published, total]) => {
    const row = createElement("div", "publication-list-item");
    row.append(createElement("strong", "", name));

    const status = createElement(
      "span",
      published === total && total > 0
        ? "project-status published"
        : "project-status",
      `${published}/${total} published`
    );

    row.append(status);
    wrapper.append(row);
  });
}

/* =========================================================
   14. NAVIGATION
========================================================= */

function showSection(sectionId) {
  const validSections = [
    "overview",
    "personal",
    "skills",
    "projects",
    "education",
    "experience",
    "certifications",
    "contact",
    "resume"
  ];

  if (!validSections.includes(sectionId)) {
    sectionId = "overview";
  }

  document.querySelectorAll(".dashboard-section").forEach(section => {
    const active = section.id === sectionId;
    section.hidden = !active;
    section.classList.toggle("active", active);
  });

  document.querySelectorAll(".sidebar-link[data-section]").forEach(link => {
    link.classList.toggle(
      "active",
      link.dataset.section === sectionId
    );
  });

  const activeLink = document.querySelector(
    `.sidebar-link[data-section="${sectionId}"]`
  );

  $("current-page-title").textContent =
    activeLink?.textContent.trim() || "Overview";

  history.replaceState(null, "", `#${sectionId}`);

  $("dashboard-sidebar")?.classList.remove("sidebar-open");
  document.querySelector(".dashboard-sidebar")?.classList.remove("sidebar-open");
}

function initializeNavigation() {
  document.querySelectorAll(".sidebar-link[data-section]").forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
      showSection(link.dataset.section);
    });
  });

  document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => {
      showSection(button.dataset.go);
    });
  });

  const initialSection = location.hash.replace("#", "") || "overview";
  showSection(initialSection);

  $("mobile-sidebar-toggle").addEventListener("click", () => {
    document.querySelector(".dashboard-sidebar").classList.toggle("sidebar-open");
  });
}

/* =========================================================
   15. EVENT LISTENERS
========================================================= */

function initializeEventListeners() {
  $("logout-button").addEventListener("click", logout);

  $("personal-form").addEventListener("submit", savePersonal);

  $("upload-profile-image-button").addEventListener(
    "click",
    uploadProfileImage
  );

  $("remove-profile-image-button").addEventListener(
    "click",
    removeProfileImage
  );

  $("add-skill-form").addEventListener("submit", addSkill);
  $("skills-form").addEventListener("submit", saveSkills);

  $("project-form").addEventListener("submit", saveProject);
  $("cancel-project-edit-button").addEventListener(
    "click",
    resetProjectForm
  );

  $("education-form").addEventListener("submit", saveEducation);
  $("cancel-education-edit-button").addEventListener(
    "click",
    resetEducationForm
  );

  $("experience-form").addEventListener("submit", saveExperience);
  $("cancel-experience-edit-button").addEventListener(
    "click",
    resetExperienceForm
  );

  $("certification-form").addEventListener("submit", saveCertification);
  $("cancel-certification-edit-button").addEventListener(
    "click",
    resetCertificationForm
  );

  $("contact-form").addEventListener("submit", saveContact);

  $("upload-resume-button").addEventListener("click", uploadResume);
  $("remove-resume-button").addEventListener("click", removeResume);

  $("toggle-personal-publish-button").addEventListener("click", () =>
    toggleSitePublication(
      "personal",
      "personal",
      "personal-publish-message",
      "personal-publish-status"
    )
  );

  $("toggle-skills-publish-button").addEventListener("click", () =>
    toggleSitePublication(
      "skills",
      "skills",
      "skills-publish-message",
      "skills-publish-status"
    )
  );

  $("toggle-contact-publish-button").addEventListener("click", () =>
    toggleSitePublication(
      "contact",
      "contact",
      "contact-publish-message",
      "contact-publish-status"
    )
  );

  $("toggle-resume-publish-button").addEventListener("click", () =>
    toggleSitePublication(
      "resume",
      "resume",
      "resume-publish-message",
      "resume-publish-status"
    )
  );

  $("experience-is-current").addEventListener("change", event => {
    $("experience-end-date").disabled = event.target.checked;

    if (event.target.checked) {
      $("experience-end-date").value = "";
    }
  });
}

/* =========================================================
   16. LOAD ALL DASHBOARD DATA
========================================================= */

async function loadAllDashboardData() {
  const results = await Promise.allSettled([
    loadPersonal(),
    loadSkills(),
    loadProjects(),
    loadEducation(),
    loadExperience(),
    loadCertifications(),
    loadContact(),
    loadResume()
  ]);

  const failed = results.filter(result => result.status === "rejected");

  if (failed.length) {
    console.error("Some dashboard sections failed to load:", failed);
    setDashboardMessage(
      "Some sections could not be loaded. Check the browser console and Supabase permissions.",
      true
    );
  }

  await refreshOverview();
}

/* =========================================================
   17. APPLICATION START
========================================================= */

async function initializeDashboard() {
  const isAdmin = await verifyAdmin();

  if (!isAdmin) return;

  initializeNavigation();
  initializeEventListeners();

  await loadAllDashboardData();

  setDashboardMessage("Dashboard loaded successfully.");
}

initializeDashboard();
