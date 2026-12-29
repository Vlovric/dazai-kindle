Context:
  
Personal projects are Spring Boot applications with the frontend packaged into a JAR that use a database. Currently, the user has to run them via a JAR or Docker. The goal is for the application to launch like a regular program, with a double-click, without installing Java, Docker, or a database.
Proposed solution:

- Packaging with embedded Java: jpackage (part of the JDK since version 14): creates an installer package (exe or msi for Windows, dmg for macOS, deb for Linux) from the JAR and a stripped-down JRE.
    
    - If automatic updates are needed: Conveyor (Hydraulic).
        
    - Alternative: GraalVM native image (supported by Spring Boot 3). Produces a single executable and fast startup, but the build is slower and issues with reflection are possible.
        
    - Database: Replace external Postgres or MySQL with an embedded file-based database: H2 or SQLite.
        
    - Store the database file in the user's home folder.
        
    - If Postgres is required: embedded Postgres (Zonky), which runs inside the application.
        
    - User experience: Automatically open the browser to localhost on startup (Desktop.getDesktop().browse(...)).
        
    - Add a system tray icon with an option to shut down the application. Acceptance criteria:
        
- The application installs and launches with a double-click, without Java pre-installed.
    
- The database works without any external installation or configuration.
    
- On startup, the browser opens automatically with the application.
    
- The application can be shut down via the system tray icon.