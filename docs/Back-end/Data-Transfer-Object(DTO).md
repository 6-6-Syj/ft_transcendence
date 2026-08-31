# Data Transfer Objects (DTOs)

A **Data Transfer Object (DTO)** is a simple object used to transfer data between software application subsystems. Unlike business objects, a DTO should not contain any business logic but only storage, accessors, and serialization methods.

---

## 🎯 Why use a DTO?

*   **Performance** : Reduce the number of network calls by aggregating data into a single transfer.
*   **Decoupling** : Separate your internal database structure (Entity) from your external API contract.
*   **Security** : Hide sensitive data (e.g., passwords, internal IDs) from the client.
*   **Control** : Define exactly what inputs are accepted and what outputs are visible.

---

## 💡 Example

> **Scenario**: A user database entity vs. what is sent to the frontend.

### ❌ The Entity (Internal)
Contains sensitive info and database logic.

```typescript
class UserEntity {
  id: number;
  username: string;
  password: string;  // Sensitive!
  createdAt: Date;
  isAdmin: boolean;  // Internal flag
}
```

### ✅ The DTO (External)
Only contains relevant data for the client.

```typescript
class UserDTO {
  username: string;
  avatarUrl: string;
}
```

---

## ✅ Best Practices

### 1. Separate Request and Response
Create specific DTOs for inputs (`UserRequestDTO`) and outputs (`UserResponseDTO`). They rarely look the same.

### 2. Use Validation
Put your validation rules (e.g., `@NotNull`, `@Email`, `@Size`) on the DTOs, not on the entities.

### 3. Immutability
Make your DTOs immutable (e.g., using `readonly` or `final` fields) to ensure data isn't accidentally altered during transport.

### 4. Keep them Flat
Avoid deep nesting if possible. Flat DTOs are easier to serialize and consume.

### 5. Automate Mapping
Use libraries like *MapStruct* (Java), *AutoMapper* (C#), or *Class-transformer* (Node) to avoid writing manual mapping boilerplate.

---

## ❌ Things to Avoid

### 1. Business Logic in DTOs
A DTO is a data container. Do not put functions like `calculateDiscount()` or `saveUser()` inside it.

### 2. Circular References
If DTO A references DTO B, DTO B should not reference DTO A.
This creates infinite loops during JSON serialization.

### 3. God Objects
Avoid creating a massive DTO with 50 fields to serve every use case. Create smaller, specific DTOs instead (e.g., `UserProfileDTO` vs `UserSummaryDTO`).

### 4. Exposing Entities Directly
Never return a Database Entity (JPA/Hibernate/Mongoose) directly to the API.
*   *Why?* You risk exposing lazy-loading errors, circular dependencies, and internal schema changes breaking the API.

---

## 💎 Summary

| Feature | Entity | DTO |
| :--- | :--- | :--- |
| **Purpose** | Database mapping | Data transport |
| **Logic** | Can contain logic | No logic |
| **Security** | Contains internal data | Sanitized/Filtered |
| **Scope** | Internal (Backend) | External (Client/Other Services) |