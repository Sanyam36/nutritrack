# NutriTrack Synopsis Draft

## Formatting Notes

- Minimum pages: `14`
- Maximum pages: `28` with spiral binding
- Main heading: `Times New Roman`, `18 pt`, `Bold`, `Center`
- Subheading: `Times New Roman`, `16 pt`, `Bold`, `Left aligned`
- Body paragraph: `Times New Roman`, `16 pt`, `Justified`
- References: `Times New Roman`, `12 pt`, `Left aligned`

---

## Title Page

**Synopsis on**

**NutriTrack: AI-Powered Nutrition and Fitness Tracking System**

in partial fulfillment of the requirement for the degree of  
**Bachelor of Technology**  
in  
**Computer Science and Engineering**

Submitted by  
`Kanishk Pratap Singh (2201331690030)`  
`Navyug Baliyan (2201331690036)`  
`Sanyam Choudhary (2201331690048)`

Under the supervision of  
`Swati Vishnoi`  
`Designation, Department of CSE`

**NOIDA INSTITUTE OF ENGINEERING AND TECHNOLOGY**  
**GREATER NOIDA**

---

## Table of Contents

| Sr. No. | Topic | Suggested Page No. |
|---|---|---|
| 1 | Title Page | i |
| 2 | Table of Contents | ii |
| 3 | Introduction | 1-3 |
| 4 | Existing Systems | 4-6 |
| 5 | Problem Statement | 7 |
| 6 | Proposed Methodology | 8-15 |
| 7 | Feasibility Study | 16-17 |
| 8 | Facilities Required for Proposed Work | 18 |
| 9 | Conclusion | 19 |
| 10 | References | 20 |

---

## Introduction

### 1.1 Overview

NutriTrack is an AI-powered nutrition and fitness tracking system designed to help users monitor calorie intake, macronutrients, hydration, physical activity, and daily wellness progress on a single smart platform. The system combines food logging, recipe import, exercise recommendations, daily progress tracking, and AI-assisted coaching to provide users with a personalized health-management experience. Unlike conventional calorie-tracking applications that mostly focus on western food databases and manual logging, NutriTrack is designed with strong support for Indian and global food habits.

The project addresses the practical challenges faced by users while maintaining diet and exercise routines. Most people stop using health apps because manual food entry is repetitive, portion estimation is difficult, and recommendations often do not match the user’s lifestyle or culture. NutriTrack solves this by integrating an intelligent food database, reference nutrition catalog, AI-assisted food scanning, recipe URL import, personalized exercise suggestions, cheat-meal recovery plans, next-meal recommendations, and user-specific dashboards.

### 1.2 Domain of the Project

This project belongs to the domain of:

- Health Informatics
- Artificial Intelligence in Wellness Applications
- Nutrition and Fitness Monitoring Systems
- Full Stack Web Application Development
- Personalized Recommendation Systems

### 1.3 Technologies Used

The proposed system uses the following technologies:

- Frontend: `React.js`
- Backend: `Node.js`, `Express.js`
- Database: `MongoDB Atlas`, `Mongoose`
- Authentication: `JWT Access Token + Refresh Token`
- Validation: `express-validator`
- Password Security: `bcrypt`
- File Upload: `multer`
- Deployment: `Vercel`
- Cloud Database Hosting: `MongoDB Atlas`
- AI Integration: image analysis and recommendation assistance through API-based AI support

### 1.4 Key Technical Concepts

The project includes several important technical concepts:

- Calorie tracking
- Macronutrient analysis
- Food reference database
- AI-assisted meal understanding
- Recipe scraping and nutrition estimation
- Personalized exercise recommendation engine
- Goal-based planning
- Real-time dashboard analytics
- Multi-user authentication and secure backend design

### 1.5 Need for the Project

Nowadays, people are becoming more conscious about fitness, calorie balance, obesity prevention, and healthy eating, but most users are unable to follow a sustainable diet plan due to lack of personalization, poor support for Indian meals, and repetitive manual entry. General fitness applications often fail to support cultural food diversity, realistic meal planning, and personalized action after overeating or missed workouts.

NutriTrack is needed because it offers:

- Simple daily logging of meals and exercise
- Better support for Indian and mixed-dish foods
- Smart insights rather than only static calorie numbers
- Goal-driven coaching for fat loss, muscle gain, and maintenance
- AI-based assistance for recipes, workouts, and food identification

---

## Existing Systems

### 2.1 Survey of Existing Systems

The current market already contains several nutrition and fitness applications. However, most of them have common limitations such as poor Indian food support, lack of adaptive recommendations, weak integration of food and exercise behavior, and insufficient personalization for real-world users.

### 2.2 Tabular Survey

| Sr. No. | Existing System | Main Features | Limitations | Gap Identified |
|---|---|---|---|---|
| 1 | MyFitnessPal | Calorie counting, food logging, barcode scanner, progress tracking | Strong western food focus, many advanced features paid, weak support for Indian home food accuracy | Lacks deep Indian recipe-level personalization |
| 2 | HealthifyMe | Indian diet plans, calorie tracking, coaching | Good India focus but still limited in dynamic AI behavior and advanced project-level customization | Can be improved with smarter AI modules and open research-style extensibility |
| 3 | Lose It! | Goal-based weight management, food diary, exercise logging | Focuses mainly on calorie counting and does not deeply integrate recipe intelligence or local diet behavior | Limited AI-assisted workflow and food culture coverage |
| 4 | Google Fit / Samsung Health | Activity monitoring, basic health summaries | Strong for activity data but weak in detailed meal analysis and custom nutrition planning | Nutrition and fitness are not tightly integrated |
| 5 | Generic Diet Apps | Simple meal logging and reminders | Repetitive manual entry, generic advice, poor personalization | No smart meal prediction, recovery actions, or adaptive recommendations |

### 2.3 Observations from Survey

From the study of existing systems, the following observations were found:

- Most applications provide food logging but not intelligent assistance.
- Many platforms are biased toward packaged or western foods.
- Recipe understanding and mixed-dish nutrition estimation are weak.
- Exercise advice is mostly generic instead of user-goal based.
- Very few applications combine nutrition, exercise, and AI-driven behavioral guidance in one system.

### 2.4 Research Gap

The project identifies the following gap:

There is a need for an integrated AI-powered health platform that combines nutrition tracking, exercise planning, Indian food understanding, recipe import, intelligent recommendations, and user behavior support within a secure and scalable architecture.

---

## Problem Statement

Current calorie-tracking and fitness-monitoring systems are often unable to provide a seamless and personalized experience to users, especially in the context of Indian and mixed-dish food habits. Most existing applications depend heavily on manual food search and repetitive data entry, which leads to low user retention. In addition, the exercise recommendations provided by many systems are generic and fail to consider actual calorie intake, remaining calorie budget, user goals, activity level, and previously consumed meals.

Another major issue is that present systems usually treat food logging, exercise tracking, recipe analysis, and progress monitoring as separate tasks instead of an intelligent connected workflow. As a result, users do not receive meaningful action-oriented guidance such as what to eat next, how to recover from a cheat meal, how much activity is needed to offset calorie surplus, or which exercise plan best suits their daily condition.

Therefore, there is a strong need for a smart, full-stack, AI-enabled nutrition and fitness tracking system that can intelligently manage food, exercise, progress, and recommendations together while maintaining accuracy, usability, scalability, and better support for Indian dietary patterns.

---

## Proposed Methodology

### 4.1 Overview of Proposed System

The proposed system, NutriTrack, will be developed as a full-stack web application consisting of a React frontend, Node.js and Express backend, and MongoDB database. The system uses modular architecture so that food tracking, exercise tracking, progress analytics, recipe import, AI scan, and recommendation engines work together but remain scalable and maintainable.

The methodology includes the following major modules:

- User Authentication and Profile Management
- Food Database and Nutrition Tracking
- Meal Logging and Daily Macro Calculation
- Exercise Logging and Recommendation Engine
- Daily Progress and Dashboard Analytics
- Recipe Import and Nutrition Estimation
- AI Food Scan and Smart Assistance
- Personalized Recommendation and Coaching Layer

### 4.2 System Architecture

The architecture follows a client-server model:

1. The frontend allows users to interact with the application.
2. The backend provides APIs for authentication, foods, meals, exercise, progress, recipe import, and recommendations.
3. MongoDB stores user profiles, food items, meal logs, exercise logs, and daily progress.
4. AI-assisted modules process recipes, food images, and recommendation requests.
5. Dashboard APIs aggregate all required data into user-friendly summaries.

### 4.3 Module Description

#### 4.3.1 User Authentication Module

This module manages:

- User registration
- Login and logout
- JWT-based session handling
- Refresh token validation
- User profile update
- Automatic calorie goal calculation using BMR formula

#### 4.3.2 Food Management Module

This module includes:

- Default food database
- MongoDB reference food database
- Food search by category and name
- Custom user-added food items
- Detailed nutrition information
- Indian and international food support

#### 4.3.3 Meal Logging Module

This module allows users to:

- Add foods to breakfast, lunch, dinner, or snacks
- Record quantity and serving size
- Calculate total calories, protein, carbohydrates, and fat
- Generate daily meal summary
- Support imported recipes and AI-detected foods

#### 4.3.4 Exercise Module

This module handles:

- Exercise logging
- Daily calorie burn tracking
- Goal-based recommendation of cardio, strength, yoga, and HIIT
- Workout plans based on surplus or deficit
- Adaptive exercise suggestions according to user profile

#### 4.3.5 Daily Progress Module

This module records:

- Calories consumed
- Calories burned
- Net calories
- Water intake
- Weight entries
- Macro totals
- Goal completion status

#### 4.3.6 Dashboard Module

The dashboard presents:

- Daily summary
- Weekly chart data
- Water and calorie goals
- Streak count
- Progress percentage
- Quick insights such as next meal suggestion or cheat meal recovery

#### 4.3.7 Recipe Import Module

This module allows a user to paste:

- Recipe website URL
- YouTube recipe URL

The system scrapes or interprets ingredients, estimates per-serving nutrition, and provides a loggable recipe item.

#### 4.3.8 AI Assistance Module

The intelligent layer supports:

- AI food scan
- Workout plan generation
- Recipe understanding
- Next-meal recommendations
- Cheat-meal damage-control suggestions

### 4.4 Development Steps

The following process will be followed during development:

1. Requirement collection and domain analysis
2. Existing system study
3. Database design and schema planning
4. API design and backend implementation
5. Frontend user interface development
6. Integration of meal, exercise, and dashboard modules
7. AI-assisted features integration
8. Testing and validation
9. Deployment and optimization

### 4.5 Use Case Diagram

#### Main Actors

- User
- Admin/Maintainer
- AI Service
- Recipe Source / External URL

#### Main Use Cases

- Register and login
- Update profile
- Search food
- Add custom food
- Log meal
- Log exercise
- Update water intake
- Import recipe from URL
- Scan food image
- Get exercise recommendations
- View dashboard and progress
- Logout

### 4.6 Use Case Description

| Use Case | Description |
|---|---|
| Register User | New user creates account and enters profile details |
| Login User | Existing user authenticates and receives JWT token |
| Update Profile | User updates age, weight, height, goal, and activity level |
| Search Food | User searches the food database and reference catalog |
| Log Meal | User logs consumed food with quantity and meal type |
| Log Exercise | User logs exercises and calories burned |
| Import Recipe | User pastes a recipe URL and the system estimates macros |
| AI Scan Food | User uploads a food image and receives estimated nutrition |
| View Dashboard | User views calories, macros, water, and weekly progress |
| Get Recommendation | User receives smart next-meal or workout recommendations |

### 4.7 ER Diagram

The main entities in the system are:

- User
- FoodItem
- FoodReferenceItem
- MealLog
- ExerciseLog
- DailyProgress
- RefreshToken

#### ER Relationship Description

- One `User` can have many `MealLog` entries.
- One `User` can have many `ExerciseLog` entries.
- One `User` can have many `DailyProgress` records.
- One `User` can create many custom `FoodItem` entries.
- One `MealLog` contains multiple food objects.
- One `ExerciseLog` contains multiple exercise objects.
- `RefreshToken` belongs to one `User`.

#### Textual ER Representation

`User (1) ----- (M) MealLog`  
`User (1) ----- (M) ExerciseLog`  
`User (1) ----- (M) DailyProgress`  
`User (1) ----- (M) FoodItem`  
`User (1) ----- (M) RefreshToken`

### 4.8 Data Flow Diagram

#### Level 0 DFD

Input:

- User profile
- Meal details
- Exercise details
- Recipe URL
- Food image

Processing:

- Authentication
- Food lookup
- Macro calculation
- Exercise recommendation
- Dashboard aggregation

Output:

- Nutrition summary
- Workout recommendation
- Daily progress
- Dashboard analytics

#### Level 1 DFD Modules

1. User enters login credentials -> authentication process -> token generation
2. User logs food -> food lookup + quantity calculation -> meal summary -> progress update
3. User logs exercise -> calorie burn calculation -> progress update
4. User imports recipe -> parsing + ingredient matching -> recipe nutrition output
5. User opens dashboard -> aggregated daily and weekly summary generated

### 4.9 Flow Chart

#### Flow for Meal Logging

Start  
-> User selects food  
-> Enter quantity  
-> Calculate calories and macros  
-> Store meal log in database  
-> Update daily progress  
-> Show updated dashboard  
-> End

#### Flow for Exercise Recommendation

Start  
-> Read user goal and profile  
-> Read calories consumed and calorie goal  
-> Detect surplus/deficit  
-> Match exercise type with goal  
-> Generate personalized plan  
-> Display exercises and calories burned  
-> End

#### Flow for Recipe Import

Start  
-> User pastes URL  
-> Fetch recipe content  
-> Extract ingredients and servings  
-> Match ingredients with food catalog  
-> Estimate macros  
-> Return importable recipe item  
-> End

### 4.10 Algorithms and Logic Used

The system uses the following logic:

- `Mifflin-St Jeor BMR Formula` for calorie-goal calculation
- Rule-based calorie surplus and deficit detection
- Category-wise macro estimation for reference foods
- Matching logic between imported recipe ingredients and nutrition database
- Personalized workout recommendation logic based on goal, calories, and activity level

### 4.11 Security Considerations

The proposed system maintains security through:

- Hashed passwords using bcrypt
- JWT access and refresh tokens
- Protected APIs with authentication middleware
- Input validation and sanitization
- Rate limiting
- Secure database access

### 4.12 Expected Advantages of Proposed System

- Better support for Indian and global foods
- Integrated food and exercise intelligence
- Smarter user guidance than standard trackers
- Secure, scalable backend
- Multi-user ready architecture
- Production deployment support using Vercel and MongoDB Atlas

---

## Feasibility Study

### 5.1 Technical Feasibility

The project is technically feasible because all required technologies are mature, well-documented, and compatible with full-stack deployment. React, Node.js, Express, and MongoDB are widely used for scalable web applications. JWT-based authentication and MongoDB Atlas support secure multi-user access. AI-based and recommendation modules can be integrated progressively without changing the core architecture.

### 5.2 Economic Feasibility

The project is economically feasible because it can be developed with open-source tools and low-cost cloud services. Core development can be done using free or student-level plans of Vercel, MongoDB Atlas, GitHub, and related tools. Paid AI services are optional and can be used only for advanced features.

### 5.3 Operational Feasibility

The project is operationally feasible because the end users already understand the need for calorie tracking, meal management, and workout guidance. The interface is simple enough for regular use, while smart features reduce manual effort and improve adoption.

### 5.4 Need and Significance

The project is significant because:

- It supports healthier lifestyle decisions.
- It solves practical meal and fitness tracking problems.
- It improves support for Indian foods and mixed dishes.
- It combines nutrition and exercise into one intelligent workflow.
- It has strong practical use for students, professionals, gym users, and health-conscious individuals.

---

## Facilities Required for Proposed Work

### 6.1 Hardware Requirements

- Laptop/Desktop with minimum `8 GB RAM`
- Intel i5 / Ryzen 5 or above
- Stable internet connection
- Smartphone camera for food-image testing

### 6.2 Software Requirements

- Operating System: `Windows 10/11`, `Linux`, or `macOS`
- Code Editor: `Visual Studio Code`
- Frontend: `React.js`
- Backend: `Node.js`, `Express.js`
- Database: `MongoDB Atlas / MongoDB Local`
- API Testing Tool: `Postman`
- Browser: `Google Chrome / Microsoft Edge`
- Version Control: `Git and GitHub`
- Deployment Platform: `Vercel`

---

## Conclusion

NutriTrack is a modern AI-powered nutrition and fitness tracking system designed to address the real limitations of current calorie and workout applications. The system provides food logging, macro tracking, exercise recommendations, recipe import, progress analytics, and intelligent support in one integrated platform. It is especially useful for users who need better personalization, Indian food support, and a stronger connection between daily eating behavior and exercise planning.

The proposed project is technically sound, practically useful, and scalable for future enhancements such as predictive logging, emotion-aware recommendations, pantry tracking, and advanced food recognition. Therefore, NutriTrack is a meaningful and innovative software project that combines health technology, artificial intelligence, and full-stack development into a useful real-world application.

---

## References

1. Mifflin, M. D., St Jeor, S. T., Hill, L. A., Scott, B. J., Daugherty, S. A., and Koh, Y. O., “A new predictive equation for resting energy expenditure in healthy individuals”, *The American Journal of Clinical Nutrition*, 1990.
2. MongoDB Documentation, “MongoDB Atlas and Mongoose Integration”, available at: https://www.mongodb.com/docs/
3. React Documentation, “React Developer Documentation”, available at: https://react.dev/
4. Express.js Documentation, “Express Web Framework for Node.js”, available at: https://expressjs.com/
5. Vercel Documentation, “Frontend and Backend Deployment Documentation”, available at: https://vercel.com/docs
6. JWT.io, “Introduction to JSON Web Tokens”, available at: https://jwt.io/
7. HealthifyMe Official Platform, product study for Indian nutrition tracking ecosystem.
8. MyFitnessPal Official Platform, product study for calorie tracking and food logging systems.

---

## Optional Extra Pages You Can Add

If your guide wants more pages, you can expand these areas:

- Literature survey with 5-7 systems
- Screenshots of the system UI
- Detailed database schema tables
- API endpoint summary
- Future scope
- Test cases
