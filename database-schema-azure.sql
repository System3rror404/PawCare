-- Canonical fresh-install schema for SQL Server and Azure SQL.
-- Includes the final payment, appointment-services, and status-consistency schema.
-- Connect to an empty database first, then run this file once.

CREATE TABLE STATUS (
  Status_ID   INT PRIMARY KEY IDENTITY(1,1),
  Status_Name VARCHAR(20) NOT NULL
);

CREATE TABLE PAYMENTS (
  Payment_ID     INT PRIMARY KEY IDENTITY(1,1),
  Payment_Method VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE CUSTOMERS (
  Customer_ID       INT PRIMARY KEY IDENTITY(1,1),
  First_Name        VARCHAR(50) NOT NULL,
  Last_Name         VARCHAR(50) NOT NULL,
  Contact_Number    VARCHAR(15) NOT NULL,
  Email             VARCHAR(100),
  Address           VARCHAR(225),
  Registration_Date DATE NOT NULL DEFAULT GETDATE(),
  Status_ID         INT NOT NULL FOREIGN KEY REFERENCES STATUS(Status_ID),
  CONSTRAINT CK_CUSTOMERS_PHONE CHECK (Contact_Number NOT LIKE '%[^0-9]%' AND LEN(Contact_Number) BETWEEN 10 AND 11)
);

CREATE TABLE PETS (
  Pet_ID        INT PRIMARY KEY IDENTITY(1,1),
  Customer_ID   INT NOT NULL FOREIGN KEY REFERENCES CUSTOMERS(Customer_ID),
  Pet_Name      VARCHAR(20) NOT NULL,
  Species       VARCHAR(30) NOT NULL,
  Breed         VARCHAR(20),
  Gender        VARCHAR(10),
  Birth_Date    DATE,
  Color         VARCHAR(20),
  Weight_Kg     DECIMAL(5,2),
  Special_Notes VARCHAR(255),
  Status_ID     INT NOT NULL FOREIGN KEY REFERENCES STATUS(Status_ID),
  CONSTRAINT CK_PETS_WEIGHT CHECK (Weight_Kg IS NULL OR (Weight_Kg > 0 AND Weight_Kg <= 999.99))
);

CREATE TABLE SERVICES (
  Service_ID       INT PRIMARY KEY IDENTITY(1,1),
  Service_Name     VARCHAR(30) NOT NULL,
  Description      VARCHAR(100),
  Price            MONEY NOT NULL,
  Duration_Minutes INT NOT NULL,
  Status_ID        INT NOT NULL FOREIGN KEY REFERENCES STATUS(Status_ID),
  CONSTRAINT CK_SERVICES_PRICE    CHECK (Price > 0 AND Price <= 9999999.99),
  CONSTRAINT CK_SERVICES_DURATION CHECK (Duration_Minutes >= 1 AND Duration_Minutes <= 99999)
);

CREATE TABLE GROOMERS (
  Groomer_ID     INT PRIMARY KEY IDENTITY(1,1),
  First_Name     VARCHAR(50) NOT NULL,
  Last_Name      VARCHAR(50) NOT NULL,
  Contact_Number VARCHAR(15) NOT NULL,
  Email          VARCHAR(100),
  Specialization VARCHAR(100),
  Status_ID      INT NOT NULL FOREIGN KEY REFERENCES STATUS(Status_ID),
  CONSTRAINT CK_GROOMERS_PHONE CHECK (Contact_Number NOT LIKE '%[^0-9]%' AND LEN(Contact_Number) BETWEEN 10 AND 11)
);

CREATE TABLE USERS (
  User_ID         INT PRIMARY KEY IDENTITY(1,1),
  Username        VARCHAR(30) NOT NULL UNIQUE,
  Password        VARCHAR(255) NOT NULL,
  First_Name      VARCHAR(50) NOT NULL,
  Last_Name       VARCHAR(50) NOT NULL,
  Role            VARCHAR(30) NOT NULL,
  Status_ID       INT NOT NULL FOREIGN KEY REFERENCES STATUS(Status_ID),
  Date_Created    DATETIME NOT NULL DEFAULT GETDATE(),
  Last_Login_Date DATETIME NOT NULL DEFAULT GETDATE(),
  CONSTRAINT CK_USERS_Password_Bcrypt CHECK (LEN(Password) = 60 AND Password LIKE '$2[aby]$%'),
  CONSTRAINT CK_USERS_ROLE CHECK (Role IN ('Groomer','Cashier','Admin'))
);

CREATE TABLE APPOINTMENTS (
  Appointment_ID   INT PRIMARY KEY IDENTITY(1,1),
  Customer_ID      INT NOT NULL FOREIGN KEY REFERENCES CUSTOMERS(Customer_ID),
  Pet_ID           INT NOT NULL FOREIGN KEY REFERENCES PETS(Pet_ID),
  Groomer_ID       INT NOT NULL FOREIGN KEY REFERENCES GROOMERS(Groomer_ID),
  Confirmed_By       INT NULL FOREIGN KEY REFERENCES USERS(User_ID),
  Appointment_Date DATE NOT NULL,
  Appointment_Time TIME NOT NULL,
  Status_ID        INT NOT NULL FOREIGN KEY REFERENCES STATUS(Status_ID),
  Date_Created     DATETIME NOT NULL DEFAULT GETDATE()
);

CREATE TABLE APPOINTMENT_SERVICES (
  Appointment_ID INT NOT NULL,
  Service_ID     INT NOT NULL,
  CONSTRAINT PK_APPOINTMENT_SERVICES PRIMARY KEY (Appointment_ID, Service_ID),
  CONSTRAINT FK_APPOINTMENT_SERVICES_APPOINTMENT FOREIGN KEY (Appointment_ID)
    REFERENCES APPOINTMENTS(Appointment_ID) ON DELETE CASCADE,
  CONSTRAINT FK_APPOINTMENT_SERVICES_SERVICE FOREIGN KEY (Service_ID)
    REFERENCES SERVICES(Service_ID)
);

CREATE TABLE TRANSACTION_HEADER (
  Transaction_Header_ID  INT PRIMARY KEY IDENTITY(1,1),
  Appointment_ID         INT NOT NULL FOREIGN KEY REFERENCES APPOINTMENTS(Appointment_ID),
  Processed_By           INT NOT NULL FOREIGN KEY REFERENCES USERS(User_ID),
  Service_Invoice_Number VARCHAR(30) NOT NULL UNIQUE,
  Invoice_Date           DATE NOT NULL DEFAULT GETDATE(),
  Reference_Num          VARCHAR(100) NULL,
  Amount_Tendered        DECIMAL(12,2) NULL,
  Change_Due             DECIMAL(12,2) NOT NULL DEFAULT 0,
  Payment_ID             INT NOT NULL FOREIGN KEY REFERENCES PAYMENTS(Payment_ID),
  Status_ID              INT NOT NULL FOREIGN KEY REFERENCES STATUS(Status_ID),
  CONSTRAINT UQ_TH_APPOINTMENT UNIQUE (Appointment_ID)
);

CREATE TABLE TRANSACTION_DETAILS (
  Transaction_Detail_ID  INT PRIMARY KEY IDENTITY(1,1),
  Transaction_Header_ID  INT NOT NULL FOREIGN KEY REFERENCES TRANSACTION_HEADER(Transaction_Header_ID),
  Service_ID             INT NOT NULL FOREIGN KEY REFERENCES SERVICES(Service_ID),
  Unit_Price             MONEY NOT NULL,
  CONSTRAINT CK_TD_PRICE CHECK (Unit_Price > 0 AND Unit_Price <= 9999999.99)
);

CREATE INDEX IX_Customers_Email              ON CUSTOMERS(Email);
CREATE INDEX IX_Customers_Status             ON CUSTOMERS(Status_ID);
CREATE INDEX IX_Pets_Customer                ON PETS(Customer_ID);
CREATE INDEX IX_Appointments_Customer        ON APPOINTMENTS(Customer_ID);
CREATE INDEX IX_Appointments_Groomer_Date    ON APPOINTMENTS(Groomer_ID, Appointment_Date);
CREATE INDEX IX_Appointments_Status          ON APPOINTMENTS(Status_ID);
CREATE INDEX IX_Appointments_Pet             ON APPOINTMENTS(Pet_ID);
CREATE INDEX IX_AppointmentServices_Service     ON APPOINTMENT_SERVICES(Service_ID);
CREATE INDEX IX_TransactionHeader_Appointment ON TRANSACTION_HEADER(Appointment_ID);
CREATE INDEX IX_TransactionDetails_Header    ON TRANSACTION_DETAILS(Transaction_Header_ID);

INSERT INTO STATUS (Status_Name)
SELECT v.Status_Name
FROM (VALUES ('Active'), ('Inactive'), ('Available'), ('Unavailable'),
             ('Pending'), ('Confirmed'), ('Declined'), ('Completed')) v(Status_Name)
WHERE NOT EXISTS (SELECT 1 FROM STATUS s WHERE s.Status_Name = v.Status_Name);

INSERT INTO PAYMENTS (Payment_Method)
SELECT v.Payment_Method
FROM (VALUES ('Cash'), ('GCash'), ('Maya'), ('Bank Transfer'), ('Card')) v(Payment_Method)
WHERE NOT EXISTS (SELECT 1 FROM PAYMENTS p WHERE p.Payment_Method = v.Payment_Method);

INSERT INTO SERVICES (Service_Name, Description, Price, Duration_Minutes, Status_ID)
SELECT v.Service_Name, v.Description, v.Price, v.Duration_Minutes, s.Status_ID
FROM (VALUES
  ('Bath & Blow Dry', 'Full bath with premium shampoo, conditioning, and blow dry', 250.00, 30, 'Available'),
  ('Full Grooming', 'Bath, haircut, nail trim, ear cleaning, and styling', 500.00, 60, 'Available'),
  ('Teeth Brushing', 'Professional dental cleaning and breath freshening', 150.00, 15, 'Available'),
  ('Deshedding Treatment', 'Specialized treatment to reduce shedding by up to 80%', 400.00, 45, 'Available'),
  ('Nail Trim', 'Careful nail clipping and filing', 100.00, 10, 'Available'),
  ('Ear Cleaning', 'Gentle ear cleaning and infection check', 80.00, 10, 'Available'),
  ('Flea Treatment', 'Medicated flea bath and preventive application', 350.00, 40, 'Unavailable')
) v(Service_Name, Description, Price, Duration_Minutes, Status_Name)
JOIN STATUS s ON s.Status_Name = v.Status_Name
WHERE NOT EXISTS (SELECT 1 FROM SERVICES existing WHERE existing.Service_Name = v.Service_Name);

GO

CREATE TRIGGER Appointments_NoDoubleBooking ON dbo.APPOINTMENTS
AFTER UPDATE
AS
BEGIN
SET NOCOUNT ON;
IF EXISTS (
SELECT 1
FROM inserted i
JOIN dbo.APPOINTMENTS a ON i.Groomer_ID = a.Groomer_ID
AND i.Appointment_Date = a.Appointment_Date
AND i.Appointment_ID <> a.Appointment_ID
JOIN dbo.STATUS aStatus ON aStatus.Status_ID = a.Status_ID
JOIN dbo.STATUS iStatus ON iStatus.Status_ID = i.Status_ID
CROSS APPLY (SELECT ISNULL(NULLIF(SUM(sv.Duration_Minutes),0),60) AS Mins
            FROM dbo.APPOINTMENT_SERVICES aps
            JOIN dbo.SERVICES sv ON sv.Service_ID = aps.Service_ID
            WHERE aps.Appointment_ID = i.Appointment_ID) di
CROSS APPLY (SELECT ISNULL(NULLIF(SUM(sv.Duration_Minutes),0),60) AS Mins
            FROM dbo.APPOINTMENT_SERVICES aps
            JOIN dbo.SERVICES sv ON sv.Service_ID = aps.Service_ID
            WHERE aps.Appointment_ID = a.Appointment_ID) da
WHERE aStatus.Status_Name IN ('Pending', 'Confirmed')
AND iStatus.Status_Name IN ('Pending', 'Confirmed')
AND i.Appointment_Time < DATEADD(MINUTE, da.Mins, a.Appointment_Time)
AND a.Appointment_Time < DATEADD(MINUTE, di.Mins, i.Appointment_Time)
)
BEGIN
RAISERROR('Double booking error: This groomer is already booked at this time slot.', 16, 1);
ROLLBACK TRANSACTION;
END
END;
GO

CREATE TRIGGER AppointmentServices_NoDoubleBooking ON dbo.APPOINTMENT_SERVICES
AFTER INSERT, UPDATE
AS
BEGIN
SET NOCOUNT ON;
IF EXISTS (
  SELECT 1
  FROM (SELECT DISTINCT Appointment_ID FROM inserted) changed
  JOIN dbo.APPOINTMENTS i ON i.Appointment_ID = changed.Appointment_ID
  JOIN dbo.APPOINTMENTS a ON i.Groomer_ID = a.Groomer_ID
    AND i.Appointment_Date = a.Appointment_Date
    AND i.Appointment_ID <> a.Appointment_ID
  JOIN dbo.STATUS aStatus ON aStatus.Status_ID = a.Status_ID
  JOIN dbo.STATUS iStatus ON iStatus.Status_ID = i.Status_ID
  CROSS APPLY (
    SELECT ISNULL(NULLIF(SUM(sv.Duration_Minutes), 0), 60) AS Mins
    FROM dbo.APPOINTMENT_SERVICES aps
    JOIN dbo.SERVICES sv ON sv.Service_ID = aps.Service_ID
    WHERE aps.Appointment_ID = i.Appointment_ID
  ) di
  CROSS APPLY (
    SELECT ISNULL(NULLIF(SUM(sv.Duration_Minutes), 0), 60) AS Mins
    FROM dbo.APPOINTMENT_SERVICES aps
    JOIN dbo.SERVICES sv ON sv.Service_ID = aps.Service_ID
    WHERE aps.Appointment_ID = a.Appointment_ID
  ) da
  WHERE aStatus.Status_Name IN ('Pending', 'Confirmed')
    AND iStatus.Status_Name IN ('Pending', 'Confirmed')
    AND i.Appointment_Time < DATEADD(MINUTE, da.Mins, a.Appointment_Time)
    AND a.Appointment_Time < DATEADD(MINUTE, di.Mins, i.Appointment_Time)
)
BEGIN
  RAISERROR('Double booking error: This groomer is already booked at this time slot.', 16, 1);
  ROLLBACK TRANSACTION;
END
END;
GO

CREATE VIEW vw_CustomerPetProfile AS
SELECT c.Customer_ID, c.First_Name, c.Last_Name, c.Contact_Number,
p.Pet_ID, p.Pet_Name, p.Species, p.Breed, p.Weight_Kg, s.Status_Name
FROM CUSTOMERS c
JOIN PETS p   ON p.Customer_ID = c.Customer_ID
JOIN STATUS s ON s.Status_ID   = c.Status_ID;
GO

CREATE VIEW vw_AppointmentSchedule AS
SELECT a.Appointment_ID, a.Appointment_Date, a.Appointment_Time,
c.First_Name AS Customer_First, c.Last_Name AS Customer_Last,
p.Pet_Name, g.First_Name AS Groomer_First, g.Last_Name AS Groomer_Last,
u.Username AS Confirmed_By_User, s.Status_Name
FROM APPOINTMENTS a
JOIN CUSTOMERS c ON c.Customer_ID = a.Customer_ID
JOIN PETS p      ON p.Pet_ID      = a.Pet_ID
JOIN GROOMERS g  ON g.Groomer_ID  = a.Groomer_ID
LEFT JOIN USERS u ON u.User_ID = a.Confirmed_By
JOIN STATUS s    ON s.Status_ID   = a.Status_ID;
GO

CREATE VIEW vw_ServiceCatalog AS
SELECT sv.Service_ID, sv.Service_Name, sv.Description, sv.Price,
sv.Duration_Minutes, s.Status_Name
FROM SERVICES sv
JOIN STATUS s ON s.Status_ID = sv.Status_ID;
GO

CREATE VIEW vw_BillingReceipt AS
SELECT th.Transaction_Header_ID, th.Service_Invoice_Number, th.Invoice_Date,
pm.Payment_Method, u.First_Name AS Processed_By_First,
u.Last_Name AS Processed_By_Last, a.Appointment_Date, sv.Service_Name, td.Unit_Price
FROM TRANSACTION_HEADER th
JOIN TRANSACTION_DETAILS td ON td.Transaction_Header_ID = th.Transaction_Header_ID
JOIN SERVICES sv            ON sv.Service_ID    = td.Service_ID
JOIN APPOINTMENTS a         ON a.Appointment_ID = th.Appointment_ID
JOIN USERS u                ON u.User_ID        = th.Processed_By
JOIN PAYMENTS pm            ON pm.Payment_ID    = th.Payment_ID;
GO

CREATE VIEW vw_DailySalesSummary AS
SELECT CAST(th.Invoice_Date AS DATE) AS Sales_Date, pm.Payment_Method,
COUNT(DISTINCT th.Transaction_Header_ID) AS Receipts,
SUM(td.Unit_Price) AS Total_Sales
FROM TRANSACTION_HEADER th
JOIN TRANSACTION_DETAILS td ON td.Transaction_Header_ID = th.Transaction_Header_ID
JOIN PAYMENTS pm            ON pm.Payment_ID = th.Payment_ID
JOIN STATUS transactionStatus ON transactionStatus.Status_ID = th.Status_ID
WHERE transactionStatus.Status_Name = 'Completed'
GROUP BY CAST(th.Invoice_Date AS DATE), pm.Payment_Method;
GO

CREATE VIEW vw_GroomerProductivity AS
SELECT g.Groomer_ID, g.First_Name, g.Last_Name,
COUNT(DISTINCT a.Appointment_ID) AS Completed_Appointments,
SUM(td.Unit_Price) AS Revenue
FROM GROOMERS g
JOIN APPOINTMENTS a         ON a.Groomer_ID = g.Groomer_ID
JOIN TRANSACTION_HEADER th  ON th.Appointment_ID = a.Appointment_ID
JOIN TRANSACTION_DETAILS td ON td.Transaction_Header_ID = th.Transaction_Header_ID
JOIN STATUS transactionStatus ON transactionStatus.Status_ID = th.Status_ID
WHERE transactionStatus.Status_Name = 'Completed'
GROUP BY g.Groomer_ID, g.First_Name, g.Last_Name;
GO

CREATE PROCEDURE sp_CheckAvailability
@Groomer_ID INT, @Date DATE, @Start TIME, @TotalMinutes INT
AS
BEGIN
SET NOCOUNT ON;
SELECT
a.Appointment_ID,
a.Appointment_Time AS Confirmed_Start,
DATEADD(MINUTE, ISNULL(NULLIF(SUM(sv.Duration_Minutes), 0), 60),
a.Appointment_Time) AS Confirmed_End
FROM APPOINTMENTS a
LEFT JOIN APPOINTMENT_SERVICES aps ON aps.Appointment_ID = a.Appointment_ID
LEFT JOIN SERVICES sv ON sv.Service_ID = aps.Service_ID
JOIN STATUS appointmentStatus ON appointmentStatus.Status_ID = a.Status_ID
WHERE a.Groomer_ID = @Groomer_ID
AND a.Appointment_Date = @Date
AND appointmentStatus.Status_Name IN ('Pending', 'Confirmed')
GROUP BY a.Appointment_ID, a.Appointment_Time
HAVING a.Appointment_Time < DATEADD(MINUTE, @TotalMinutes, @Start)
AND DATEADD(MINUTE, ISNULL(NULLIF(SUM(sv.Duration_Minutes), 0), 60),
a.Appointment_Time) > @Start;
END
GO

CREATE PROCEDURE sp_Appointment_Create
@Customer_ID INT, @Pet_ID INT, @Groomer_ID INT,
@Confirmed_By INT = NULL, @Appointment_Date DATE, @AppointmentTime VARCHAR(20),
@ServicesJson NVARCHAR(MAX)
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Pending INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Pending');
IF ISJSON(@ServicesJson) <> 1
BEGIN
  RAISERROR('A JSON array of service IDs is required.', 16, 1);
  RETURN;
END

DECLARE @SelectedServices TABLE (Service_ID INT PRIMARY KEY);
IF EXISTS (
  SELECT 1 FROM OPENJSON(@ServicesJson)
  WHERE TRY_CONVERT(INT, [value]) IS NULL
)
BEGIN
  RAISERROR('Service IDs must be valid integers.', 16, 1);
  RETURN;
END
INSERT INTO @SelectedServices (Service_ID)
SELECT DISTINCT TRY_CONVERT(INT, [value]) FROM OPENJSON(@ServicesJson);

IF NOT EXISTS (SELECT 1 FROM @SelectedServices)
BEGIN
  RAISERROR('At least one service is required.', 16, 1);
  RETURN;
END
IF EXISTS (
  SELECT 1
  FROM @SelectedServices selected
  LEFT JOIN dbo.SERVICES service ON service.Service_ID = selected.Service_ID
  WHERE service.Service_ID IS NULL
)
BEGIN
  RAISERROR('One or more selected services do not exist.', 16, 1);
  RETURN;
END

BEGIN TRY
  BEGIN TRANSACTION;
  INSERT INTO dbo.APPOINTMENTS
    (Customer_ID, Pet_ID, Groomer_ID, Confirmed_By, Appointment_Date, Appointment_Time, Status_ID)
  VALUES
    (@Customer_ID, @Pet_ID, @Groomer_ID, @Confirmed_By, @Appointment_Date, @AppointmentTime, @Pending);
  DECLARE @Appointment_ID INT = SCOPE_IDENTITY();
  INSERT INTO dbo.APPOINTMENT_SERVICES (Appointment_ID, Service_ID)
  SELECT @Appointment_ID, Service_ID FROM @SelectedServices;
  COMMIT TRANSACTION;
  SELECT @Appointment_ID AS Appointment_ID;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH
END
GO

CREATE PROCEDURE sp_Appointment_Reschedule
@Appointment_ID INT, @New_Date DATE, @New_Time TIME, @New_Groomer_ID INT
AS
BEGIN
SET NOCOUNT ON;
IF NOT EXISTS (SELECT 1 FROM GROOMERS WHERE Groomer_ID = @New_Groomer_ID)
BEGIN
RAISERROR('Groomer not found.', 16, 1);
RETURN;
END
IF NOT EXISTS (
  SELECT 1
  FROM APPOINTMENTS a
  JOIN STATUS s ON s.Status_ID = a.Status_ID
  WHERE a.Appointment_ID = @Appointment_ID
    AND s.Status_Name IN ('Pending', 'Confirmed')
)
BEGIN
RAISERROR('Only Pending or Confirmed appointments can be rescheduled.', 16, 1);
RETURN;
END
UPDATE APPOINTMENTS
SET Appointment_Date = @New_Date, Appointment_Time = @New_Time, Groomer_ID = @New_Groomer_ID
WHERE Appointment_ID = @Appointment_ID;
END
GO

CREATE PROCEDURE sp_Appointment_Confirm @Appointment_ID INT, @Confirmed_By INT = NULL
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Pending INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Pending');
DECLARE @Confirmed INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Confirmed');
UPDATE APPOINTMENTS SET Status_ID = @Confirmed, Confirmed_By = @Confirmed_By
WHERE Appointment_ID = @Appointment_ID AND Status_ID = @Pending;
END
GO

CREATE PROCEDURE sp_Appointment_Cancel @Appointment_ID INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Pending INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Pending');
DECLARE @Confirmed INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Confirmed');
DECLARE @Declined INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Declined');
UPDATE APPOINTMENTS SET Status_ID = @Declined
WHERE Appointment_ID = @Appointment_ID AND Status_ID IN (@Pending, @Confirmed);
END
GO

CREATE PROCEDURE sp_Appointment_Complete @Appointment_ID INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Confirmed INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Confirmed');
DECLARE @Completed INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Completed');
UPDATE APPOINTMENTS SET Status_ID = @Completed
WHERE Appointment_ID = @Appointment_ID AND Status_ID = @Confirmed;
END
GO

CREATE PROCEDURE sp_Customer_Insert
@First_Name VARCHAR(50), @Last_Name VARCHAR(50), @Contact_Number VARCHAR(15),
@Email VARCHAR(100) = NULL, @Address VARCHAR(225) = NULL
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Active INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Active');
INSERT INTO CUSTOMERS (First_Name, Last_Name, Contact_Number, Email, Address, Status_ID)
VALUES (@First_Name, @Last_Name, @Contact_Number, @Email, @Address, @Active);
SELECT SCOPE_IDENTITY() AS Customer_ID;
END
GO

CREATE PROCEDURE sp_Customer_Update
@Customer_ID INT, @First_Name VARCHAR(50), @Last_Name VARCHAR(50),
@Contact_Number VARCHAR(15), @Email VARCHAR(100) = NULL, @Address VARCHAR(225) = NULL
AS
BEGIN
SET NOCOUNT ON;
UPDATE CUSTOMERS
SET First_Name = @First_Name, Last_Name = @Last_Name,
Contact_Number = @Contact_Number, Email = @Email, Address = @Address
WHERE Customer_ID = @Customer_ID;
END
GO

CREATE PROCEDURE sp_Customer_Deactivate @Customer_ID INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Inactive INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Inactive');
UPDATE CUSTOMERS SET Status_ID = @Inactive WHERE Customer_ID = @Customer_ID;
END
GO

CREATE PROCEDURE sp_Customer_Reactivate @Customer_ID INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Active INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Active');
UPDATE CUSTOMERS SET Status_ID = @Active WHERE Customer_ID = @Customer_ID;
END
GO

CREATE PROCEDURE sp_Customer_Search @Term VARCHAR(50)
AS
BEGIN
SET NOCOUNT ON;
SELECT Customer_ID, First_Name, Last_Name, Contact_Number, Email
FROM CUSTOMERS
WHERE First_Name LIKE '%' + @Term + '%'
OR Last_Name LIKE '%' + @Term + '%'
OR Contact_Number LIKE '%' + @Term + '%';
END
GO

CREATE PROCEDURE sp_Pet_Insert
@Customer_ID INT, @Pet_Name VARCHAR(20), @Species VARCHAR(30),
@Breed VARCHAR(20) = NULL, @Gender VARCHAR(10) = NULL, @Birth_Date DATE = NULL,
@Color VARCHAR(20) = NULL, @Weight_Kg DECIMAL(5,2) = NULL, @Special_Notes VARCHAR(255) = NULL
AS
BEGIN
SET NOCOUNT ON;
IF NOT EXISTS (SELECT 1 FROM CUSTOMERS WHERE Customer_ID = @Customer_ID)
BEGIN
RAISERROR('Customer not found.', 16, 1);
RETURN;
END
DECLARE @Active INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Active');
INSERT INTO PETS (Customer_ID, Pet_Name, Species, Breed, Gender, Birth_Date, Color, Weight_Kg, Special_Notes, Status_ID)
VALUES (@Customer_ID, @Pet_Name, @Species, @Breed, @Gender, @Birth_Date, @Color, @Weight_Kg, @Special_Notes, @Active);
SELECT SCOPE_IDENTITY() AS Pet_ID;
END
GO

CREATE PROCEDURE sp_Pet_Update
@Pet_ID INT, @Pet_Name VARCHAR(20), @Species VARCHAR(30), @Breed VARCHAR(20) = NULL,
@Gender VARCHAR(10) = NULL, @Birth_Date DATE = NULL, @Color VARCHAR(20) = NULL,
@Weight_Kg DECIMAL(5,2) = NULL, @Special_Notes VARCHAR(255) = NULL
AS
BEGIN
SET NOCOUNT ON;
UPDATE PETS
SET Pet_Name = @Pet_Name, Species = @Species, Breed = @Breed, Gender = @Gender,
Birth_Date = @Birth_Date, Color = @Color, Weight_Kg = @Weight_Kg, Special_Notes = @Special_Notes
WHERE Pet_ID = @Pet_ID;
END
GO

CREATE PROCEDURE sp_Pet_Deactivate @Pet_ID INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Inactive INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Inactive');
UPDATE PETS SET Status_ID = @Inactive WHERE Pet_ID = @Pet_ID;
END
GO

CREATE PROCEDURE sp_Pet_Reactivate @Pet_ID INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Active INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Active');
UPDATE PETS SET Status_ID = @Active WHERE Pet_ID = @Pet_ID;
END
GO

CREATE PROCEDURE sp_Service_Insert
@Service_Name VARCHAR(30), @Description VARCHAR(100) = NULL,
@Price MONEY, @Duration_Minutes INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Available INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Available');
INSERT INTO SERVICES (Service_Name, Description, Price, Duration_Minutes, Status_ID)
VALUES (@Service_Name, @Description, @Price, @Duration_Minutes, @Available);
SELECT SCOPE_IDENTITY() AS Service_ID;
END
GO

CREATE PROCEDURE sp_Service_Update
@Service_ID INT, @Service_Name VARCHAR(30), @Description VARCHAR(100) = NULL,
@Price MONEY, @Duration_Minutes INT
AS
BEGIN
SET NOCOUNT ON;
UPDATE SERVICES
SET Service_Name = @Service_Name, Description = @Description,
Price = @Price, Duration_Minutes = @Duration_Minutes
WHERE Service_ID = @Service_ID;
END
GO

CREATE PROCEDURE sp_Service_SetAvailability @Service_ID INT, @Is_Available BIT
AS
BEGIN
SET NOCOUNT ON;
UPDATE SERVICES
SET Status_ID = CASE WHEN @Is_Available = 1
  THEN (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Available')
  ELSE (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Unavailable') END
WHERE Service_ID = @Service_ID;
END
GO

CREATE PROCEDURE sp_Service_Delete @Service_ID INT
AS
BEGIN
SET NOCOUNT ON;
DELETE FROM SERVICES WHERE Service_ID = @Service_ID;
END
GO

CREATE PROCEDURE sp_Groomer_Insert
@First_Name VARCHAR(50), @Last_Name VARCHAR(50), @Contact_Number VARCHAR(15),
@Email VARCHAR(100) = NULL, @Specialization VARCHAR(100) = NULL
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Available INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Available');
INSERT INTO GROOMERS (First_Name, Last_Name, Contact_Number, Email, Specialization, Status_ID)
VALUES (@First_Name, @Last_Name, @Contact_Number, @Email, @Specialization, @Available);
SELECT SCOPE_IDENTITY() AS Groomer_ID;
END
GO

CREATE PROCEDURE sp_Groomer_Update
@Groomer_ID INT, @First_Name VARCHAR(50), @Last_Name VARCHAR(50),
@Contact_Number VARCHAR(15), @Email VARCHAR(100) = NULL, @Specialization VARCHAR(100) = NULL
AS
BEGIN
SET NOCOUNT ON;
UPDATE GROOMERS
SET First_Name = @First_Name, Last_Name = @Last_Name, Contact_Number = @Contact_Number,
Email = @Email, Specialization = @Specialization
WHERE Groomer_ID = @Groomer_ID;
END
GO

CREATE PROCEDURE sp_Groomer_SetAvailability @Groomer_ID INT, @Is_Available BIT
AS
BEGIN
SET NOCOUNT ON;
UPDATE GROOMERS
SET Status_ID = CASE WHEN @Is_Available = 1
  THEN (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Available')
  ELSE (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Unavailable') END
WHERE Groomer_ID = @Groomer_ID;
END
GO

CREATE PROCEDURE sp_User_Insert
@Username VARCHAR(30), @Password VARCHAR(255), @First_Name VARCHAR(50),
@Last_Name VARCHAR(50), @Role VARCHAR(30)
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Active INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Active');
INSERT INTO USERS (Username, Password, First_Name, Last_Name, Role, Status_ID)
VALUES (@Username, @Password, @First_Name, @Last_Name, @Role, @Active);
SELECT SCOPE_IDENTITY() AS User_ID;
END
GO

CREATE PROCEDURE sp_User_Update
@User_ID INT, @Username VARCHAR(30), @First_Name VARCHAR(50), @Last_Name VARCHAR(50), @Role VARCHAR(30)
AS
BEGIN
SET NOCOUNT ON;
UPDATE USERS SET Username = @Username, First_Name = @First_Name, Last_Name = @Last_Name, Role = @Role
WHERE User_ID = @User_ID;
END
GO

CREATE PROCEDURE sp_User_Deactivate @User_ID INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Inactive INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Inactive');
UPDATE USERS SET Status_ID = @Inactive WHERE User_ID = @User_ID;
END
GO

CREATE PROCEDURE sp_User_Reactivate @User_ID INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Active INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Active');
UPDATE USERS SET Status_ID = @Active WHERE User_ID = @User_ID;
END
GO

CREATE PROCEDURE sp_User_ChangePassword @User_ID INT, @Password VARCHAR(255)
AS
BEGIN
SET NOCOUNT ON;
IF LEN(@Password) <> 60 OR @Password NOT LIKE '$2[aby]$%'
BEGIN
RAISERROR('Password must be a bcrypt hash.', 16, 1);
RETURN;
END
UPDATE USERS SET Password = @Password WHERE User_ID = @User_ID;
END
GO

CREATE PROCEDURE sp_User_Authenticate @Username VARCHAR(30)
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Active INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Active');
DECLARE @Inactive INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Inactive');
UPDATE USERS SET Status_ID = @Inactive
WHERE Status_ID = @Active AND Last_Login_Date < DATEADD(YEAR, -1, GETDATE());
DECLARE @User_ID INT = (SELECT User_ID FROM USERS WHERE Username = @Username AND Status_ID = @Active);
IF @User_ID IS NULL
BEGIN
RAISERROR('Account is inactive or not found.', 16, 1);
RETURN;
END
UPDATE USERS SET Last_Login_Date = GETDATE() WHERE User_ID = @User_ID;
SELECT User_ID, Username, First_Name, Last_Name, Role, Status_ID FROM USERS WHERE User_ID = @User_ID;
END
GO

CREATE PROCEDURE sp_Transaction_Create
@Appointment_ID INT, @Processed_By INT, @Payment_ID INT
AS
BEGIN
SET NOCOUNT ON;
DECLARE @Pending INT   = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Pending');
DECLARE @Confirmed INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Confirmed');
DECLARE @Completed INT = (SELECT Status_ID FROM STATUS WHERE Status_Name = 'Completed');
IF NOT EXISTS (SELECT 1 FROM PAYMENTS WHERE Payment_ID = @Payment_ID)
BEGIN
RAISERROR('Payment method not found.', 16, 1);
RETURN;
END
IF NOT EXISTS (SELECT 1 FROM APPOINTMENTS
WHERE Appointment_ID = @Appointment_ID AND Status_ID IN (@Confirmed, @Completed))
BEGIN
RAISERROR('Appointment must be Confirmed or Completed before invoicing.', 16, 1);
RETURN;
END
IF NOT EXISTS (SELECT 1 FROM APPOINTMENT_SERVICES WHERE Appointment_ID = @Appointment_ID)
BEGIN
RAISERROR('Appointment must have at least one service before invoicing.', 16, 1);
RETURN;
END
UPDATE APPOINTMENTS SET Status_ID = @Completed
WHERE Appointment_ID = @Appointment_ID AND Status_ID = @Confirmed;
DECLARE @Invoice VARCHAR(30) = 'INV-' + CAST(YEAR(GETDATE()) AS VARCHAR(4)) + '-'
+ RIGHT('0000' + CAST(@Appointment_ID AS VARCHAR(10)), 4);
INSERT INTO TRANSACTION_HEADER (Appointment_ID, Processed_By, Service_Invoice_Number, Payment_ID, Status_ID)
VALUES (@Appointment_ID, @Processed_By, @Invoice, @Payment_ID, @Pending);
DECLARE @Header_ID INT = SCOPE_IDENTITY();
INSERT INTO TRANSACTION_DETAILS (Transaction_Header_ID, Service_ID, Unit_Price)
SELECT @Header_ID, aps.Service_ID, sv.Price
FROM APPOINTMENT_SERVICES aps
JOIN SERVICES sv ON sv.Service_ID = aps.Service_ID
WHERE aps.Appointment_ID = @Appointment_ID;
SELECT @Header_ID AS Transaction_Header_ID, @Invoice AS Service_Invoice_Number;
END
GO

CREATE PROCEDURE sp_TransactionDetail_Add @Transaction_Header_ID INT, @Service_ID INT
AS
BEGIN
SET NOCOUNT ON;
INSERT INTO TRANSACTION_DETAILS (Transaction_Header_ID, Service_ID, Unit_Price)
SELECT @Transaction_Header_ID, Service_ID, Price FROM SERVICES WHERE Service_ID = @Service_ID;
END
GO

CREATE PROCEDURE sp_TransactionDetail_Remove @Transaction_Detail_ID INT
AS
BEGIN
SET NOCOUNT ON;
DELETE FROM TRANSACTION_DETAILS WHERE Transaction_Detail_ID = @Transaction_Detail_ID;
END
GO
