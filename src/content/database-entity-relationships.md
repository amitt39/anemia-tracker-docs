# Entity Relationships

## Relationship diagrams

### School and class hierarchy

```mermaid
---
config:
  themeCSS: ".nodeLabel { font-size: 17px !important; font-weight: 700 !important; }"
---
erDiagram
    SCHOOLS ||--o{ TEACHERS : employs
    SCHOOLS ||--o{ CLASSROOMS : has
    SCHOOLS ||--o{ SCHOOL_PASSWORD_RESET_CHALLENGES : issues
    TEACHERS o|--o{ CLASSROOMS : assigned
    CLASSROOMS ||--o{ STUDENTS : enrolls
```

- A classroom belongs to one school and may have zero or one primary assigned teacher (`classrooms.teacher_id` is nullable).
- A teacher belongs to one school and can be assigned to multiple classrooms.
- The composite foreign key on `classrooms(teacher_id, school_id)` references `teachers(teacher_id, school_id)`, preventing a classroom from assigning a teacher from another school.
- A student belongs to one classroom at a time. The API can move a student between classrooms in the same school.
- Each password-reset challenge references one school through `school_id`. A school can have multiple challenge rows over time, including consumed and expired rows.

### Screening and supplementation records

```mermaid
---
config:
  themeCSS: ".nodeLabel { font-size: 17px !important; font-weight: 700 !important; }"
---
erDiagram
    STUDENTS ||--o{ HB_TESTS : has
    TEACHERS ||--o{ HB_TESTS : recorded_by
    HB_TESTS ||--o{ TABLET_COURSES : reference
    STUDENTS ||--o{ TABLET_COURSES : receives
    TABLET_COURSES ||--o{ TABLET_DOSES : schedules
```

`tablet_courses` stores both `student_id` and `test_id`. The API requires the Hb test to belong to the same student, but the schema has two independent foreign keys rather than a composite constraint that proves that relationship.

### Parent authorization and dose attribution

```mermaid
---
config:
  themeCSS: ".nodeLabel { font-size: 17px !important; font-weight: 700 !important; }"
---
erDiagram
    SCHOOLS ||--o{ SCHOOL_PARENTS : invites
    PARENTS ||--o{ SCHOOL_PARENTS : belongs
    STUDENTS ||--o{ STUDENT_PARENTS : linked
    PARENTS ||--o{ STUDENT_PARENTS : guardian
    PARENTS o|--o{ TABLET_DOSES : reported_by
```

`school_parents` and `student_parents` are separate relationship layers. A school membership does not by itself identify an individual child, and a child link does not by itself establish current school membership. `tablet_doses.reported_by` references a parent only, so the current schema cannot attribute a dose report to a teacher.
