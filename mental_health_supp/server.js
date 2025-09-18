const express = require('express');
const mysql = require('mysql2');
const bcrypt = require('bcryptjs');
const bodyParser = require('body-parser');
const session = require('express-session');
const path = require('path');

const app = express();

// Database connection
const db = mysql.createConnection({
    host: 'localhost',
    port: 3307, // Include MySQL port
    user: 'root',
    password: 'RootPass@1918',
    database: 'mental_health_platform'
});

db.connect((err) => {
    if (err) throw err;
    console.log('Connected to MySQL database');
});

// Middleware
app.use(express.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(session({
    secret: 'secretkey',
    resave: false,
    saveUninitialized: true,
    cookie:{secure:false}
}));
app.use(express.static(path.join(__dirname, './public')));

// **Client Signup**
app.post('/client_signup', async (req, res) => {
    const { name, age, email, location, mobile, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);

    const sql = `INSERT INTO clients (name, age, email, location, mobile, password) VALUES (?, ?, ?, ?, ?, ?)`;
    db.query(sql, [name, age, email, location, mobile, hashedPassword], (err) => {
        if (err) {
            res.send('Error: ' + err.message);
        } else {
            res.redirect('/client_log_in.html');
        }
    });
});

// **Therapist Signup**
app.post('/therapist_signup', async (req, res) => {
    const { name, mobile, email, speciality, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);

    const sql = `INSERT INTO therapists (name, mobile, email, speciality, password) VALUES (?, ?, ?, ?, ?)`;
    db.query(sql, [name, mobile, email, speciality, hashedPassword], (err) => {
        if (err) {
            res.send('Error: ' + err.message);
        } else {
            res.redirect('/therapist_login_in.html');
        }
    });
});

// **Client Login**
app.post('/client_login', (req, res) => {
    const { name, password } = req.body;

    // Query the database to fetch the client by name
    const sql = `SELECT * FROM clients WHERE name = ?`;
    db.query(sql, [name], async (err, results) => {
        if (err) {
            console.error('Database query error:', err.message);
            return res.status(500).send('An error occurred. Please try again later.');
        }

        // Check if a user with the given name exists
        if (results && results.length > 0) {
            const client = results[0]; // Fetch the first result

            // Compare the provided password with the hashed password in the database
            const match = await bcrypt.compare(password, client.password);
            if (match) {
                // Store client details in the session
                req.session.client = {
                    id: client.id,       // Client's unique ID
                    name: client.name,   // Client's name
                    email: client.email  // Client's email
                };
                
                // Redirect to the client page
                res.redirect(`/client_page.html`);
            } else {
                // Password does not match
                res.status(401).send('Invalid username or password.');
            }
        } else {
            // No client found with the provided name
            res.status(404).send('No user found with this username.');
        }
    });
});



// Therapist Login Route
// Therapist Login Route
app.post('/therapist_login', (req, res) => {
    const { name, password } = req.body;

    const sql = `SELECT * FROM therapists WHERE LOWER(name) = LOWER(?)`;
    db.query(sql, [name.trim()], async (err, results) => {
        if (err) {
            console.error('Database query error:', err.message);
            return res.status(500).send('An error occurred. Please try again later.');
        }

        if (results && results.length > 0) {
            const therapist = results[0];
            const match = await bcrypt.compare(password, therapist.password);

            if (match) {
                // Store therapist's name and email in the session
                req.session.therapist = {
                    name: therapist.name,
                    email: therapist.email
                };

                console.log('Login successful for:', therapist.name);

                // Send therapist name as JSON to the client
                res.json({
                    success: true,
                    therapistName: therapist.name
                });
            } else {
                console.log('Invalid password');
                res.status(401).json({ success: false, message: 'Invalid password.' });
            }
        } else {
            console.log('No therapist found with this name');
            res.status(404).json({ success: false, message: 'No therapist found with this name.' });
        }
    });
});






// Admin login
app.post('/admin_login', (req, res) => {
    const { name, password } = req.body;
    if (name == 'admin' && password == '1234') {
        res.redirect('/admin_page.html');
    } else if (!name || !password) {
        return res.status(400).send('Please provide both name and password.');
    } else {
        res.send('Wrong name or password');
    }
});

// **Route to Get Username for Display on Page**
app.get('/get-username', (req, res) => {
    if (req.session.username) {
        res.json({ username: req.session.name });
    } else {
        res.json({ username: 'Therapist!!!' });
    }
});

// Route to fetch clients data
app.get('/clients-data', (req, res) => {
    const sql = 'SELECT * FROM clients';
    db.query(sql, (err, results) => {
        if (err) {
            res.status(500).send('Error retrieving clients data');
        } else {
            res.json(results); // Send JSON response
        }
    });
});

// Route to fetch therapists data
app.get('/therapists-data', (req, res) => {
    const sql = 'SELECT * FROM therapists';
    db.query(sql, (err, results) => {
        if (err) {
            res.status(500).send('Error retrieving therapists data');
        } else {
            res.json(results); // Send JSON response
        }
    });
});

// Simple route to get appointments data
app.get('/appointments', (req, res) => {
    const query = 'SELECT * FROM appointments';

    db.query(query, (err, appointments) => {
        if (err) {
            return res.status(500).json({ error: 'Error fetching appointments.' });
        }

        // Format the appointment date before sending it to the frontend
        appointments = appointments.map(appointment => {
            appointment.appointment_date = moment(appointment.appointment_date).format('YYYY-MM-DD');  // Ensure proper format
            return appointment;
        });

        res.json(appointments);
    });
});



//simple route to get appointments data for particular therapist

app.get('/therapist_specific_appointments', (req, res) => {
    // Check if the therapist is logged in
    if (!req.session.therapist.name) {
        console.error('Unauthorized access attempt to /therapist_specific_appointments');
        return res.status(401).send('Unauthorized. Please log in.');
    }

    const therapistName = req.session.therapist.name;

    // Validate therapistName
    if (!therapistName || typeof therapistName !== 'string' || therapistName.trim() === '') {
        console.error('Invalid therapistName:', therapistName);
        return res.status(400).send('Invalid therapist name.');
    }

    console.log('Fetching appointments for therapist:', therapistName);

    // SQL query to get appointments for the logged-in therapist
    const sql = `
        SELECT * FROM appointments
        WHERE therapist_name = ?
    `;

    db.query(sql, [therapistName.trim()], (err, results) => {
        if (err) {
            console.error('Database query error:', err.message);
            return res.status(500).send('Error retrieving appointments data.');
        }

        if (results.length === 0) {
            console.log('No appointments found for therapist:', therapistName);
            return res.status(404).send('No appointments found.');
        }

        // Format the appointment date before sending it to the frontend
        const formattedResults = results.map(appointment => {
            // Format the date to 'YYYY-MM-DD' (make sure moment.js is imported and available)
            appointment.appointment_date = moment(appointment.appointment_date).format('YYYY-MM-DD');
            return appointment;
        });

        console.log('Appointments fetched and formatted:', formattedResults);
        res.json(formattedResults);  // Send the formatted results back to the frontend
    });
});

// Route to fetch appointment deletion logs
app.get('/deletion-logs', (req, res) => {
    const query = 'SELECT * FROM appointment_deletion_log '; // Fetch logs ordered by the deletion timestamp

    db.query(query, (err, logs) => {
        if (err) {
            console.error("Error fetching deletion logs:", err);
            return res.status(500).json({ error: 'Error fetching deletion logs.' });
        }

        res.json(logs); // Return the logs as JSON response
    });
});



// Client-specific appointments route
app.get('/client_specific_appointments', (req, res) => {
    // Check if the client is logged in (i.e., session contains client details)
    if (!req.session.client || !req.session.client.name) {
        console.error('Unauthorized access attempt to /client_specific_appointments');
        return res.status(401).send('Unauthorized. Please log in.');
    }

    const clientName = req.session.client.name;  // Get client name from session

    // Validate clientName
    if (!clientName || typeof clientName !== 'string' || clientName.trim() === '') {
        console.error('Invalid clientName:', clientName);
        return res.status(400).send('Invalid client name.');
    }

    console.log('Fetching appointments for client:', clientName);

    // SQL query to get appointments for the logged-in client
    const sql = `
        SELECT * FROM appointments
        WHERE client_name = ?
    `;

    db.query(sql, [clientName.trim()], (err, results) => {
        if (err) {
            console.error('Database query error:', err.message);
            return res.status(500).send('Error retrieving appointments data.');
        }

        if (results.length === 0) {
            console.log('No appointments found for client:', clientName);
            return res.status(404).send('No appointments found.');
        }

        // Format the appointment date before sending it to the frontend
        const formattedResults = results.map(appointment => {
            appointment.appointment_date = moment(appointment.appointment_date).format('YYYY-MM-DD');
            return appointment;
        });

        console.log('Appointments fetched and formatted:', formattedResults);
        res.json(formattedResults);  // Send the formatted results back to the frontend
    });
});


//session client
app.get('/check_session', (req, res) => {
    if (req.session.client) {
        res.json({ clientName: req.session.client.name }); // Send the client name
    } else {
        res.status(401).json({ error: 'Client session not found' });
    }
});







// Route to fetch combined users data with sequential IDs
app.get('/users-data', (req, res) => {
    const combinedQuery = `
        SELECT 
            ROW_NUMBER() OVER () AS id, 
            name, 
            email, 
            mobile, 
            role 
        FROM (
            SELECT name, email, mobile, 'Client' AS role FROM clients
            UNION ALL
            SELECT name, email, mobile, 'Therapist' AS role FROM therapists
        ) AS combined_table
    `;

    db.query(combinedQuery, (err, results) => {
        if (err) {
            res.status(500).send('Error retrieving users data');
        } else {
            res.json(results); // Send combined data with sequential IDs
        }
    });
});

const moment = require('moment');
// Handle appointment booking
// Book an appointment
app.post('/book-appointment', (req, res) => {
    const { therapistName, appointmentDate } = req.body;

    if (!req.session.client) {
        return res.status(401).json({ error: 'Please log in as a client.' });
    }

    const client = req.session.client;

    if (!therapistName || !appointmentDate) {
        return res.status(400).json({ error: 'Therapist name and appointment date are required.' });
    }

    const formattedDate = moment(appointmentDate, 'YYYY-MM-DD', true);
    if (!formattedDate.isValid()) {
        return res.status(400).json({ error: 'Invalid date format. Please use YYYY-MM-DD.' });
    }

    const therapistQuery = 'SELECT * FROM therapists WHERE name = ?';
    db.query(therapistQuery, [therapistName.trim()], (err, therapistResult) => {
        if (err) {
            console.error('Database error:', err);
            return res.status(500).json({ error: 'Error while fetching therapist data.' });
        }
        if (therapistResult.length === 0) {
            return res.status(404).json({ error: 'Therapist not found. Please enter a valid name.' });
        }

        const therapist = therapistResult[0];
        const appointmentQuery = `
            INSERT INTO appointments (client_name, client_email, therapist_name, therapist_email, appointment_date, status)
            VALUES (?, ?, ?, ?, ?, 'Pending')
        `;
        const appointmentValues = [
            client.name,
            client.email,
            therapist.name,
            therapist.email,
            formattedDate.format('YYYY-MM-DD'),
        ];

        db.query(appointmentQuery, appointmentValues, (err, result) => {
            if (err) {
                console.error('Error booking appointment:', err);
                return res.status(500).json({ error: 'Error booking the appointment.' });
            }

            // Placeholder for real-time notification
            console.log('Notify therapist:', therapist.email);

            res.json({ message: 'Appointment successfully requested and awaiting confirmation.' });
        });
    });
});

// Get pending appointments for the therapist
app.get('/therapist/pending-appointments', (req, res) => {
    if (!req.session.therapist) {
        return res.status(401).json({ error: 'Please log in as a therapist.' });
    }

    const therapistEmail = req.session.therapist.email;

    const query = `
        SELECT * FROM appointments 
        WHERE therapist_email = ? AND status = 'Pending'
    `;
    db.query(query, [therapistEmail], (err, results) => {
        if (err) {
            return res.status(500).json({ error: 'Error retrieving pending appointments.' });
        }

        if (results.length === 0) {
            return res.status(200).json([]); // Return an empty array if no pending appointments
        }

        res.json(results); // Send appointments data to the frontend
    });
});

// Handle therapist action (Confirm/Decline appointment)
app.post('/therapist/confirm-appointment', (req, res) => {
    console.log('Received request body:', req.body);  // Debugging log
    const { appointmentId, action } = req.body;
    console.log('Received appointmentId:', appointmentId, 'action:', action);

    if (!req.session.therapist) {
        console.error('Therapist is not logged in');
        return res.status(401).json({ error: 'Please log in as a therapist.' });
    }

    if (!appointmentId || !action) {
        console.error('Missing appointmentId or action');
        return res.status(400).json({ error: 'appointmentId and action are required.' });
    }

    const therapistEmail = req.session.therapist.email;

    if (action !== 'Confirmed' && action !== 'Declined') {
        console.error('Invalid action:', action);
        return res.status(400).json({ error: 'Invalid action. Action must be "Confirmed" or "Declined".' });
    }

    // Check if the appointment exists and is pending
    const checkQuery = `
        SELECT * FROM appointments 
        WHERE id = ? AND therapist_email = ? AND status = 'Pending'
    `;
    db.query(checkQuery, [appointmentId, therapistEmail], (err, result) => {
        if (err) {
            console.error('Error checking appointment status:', err.message);
            return res.status(500).json({ error: 'Error checking appointment status.' });
        }

        if (result.length === 0) {
            console.log('Appointment not found or already processed. appointmentId:', appointmentId);
            return res.status(404).json({ error: 'Appointment not found or already processed.' });
        }

        // Proceed to update the appointment status
        const updateQuery = `
            UPDATE appointments 
            SET status = ? 
            WHERE id = ? AND therapist_email = ?
        `;
        db.query(updateQuery, [action, appointmentId, therapistEmail], (err, result) => {
            if (err) {
                console.error('Error updating appointment:', err.message);
                return res.status(500).json({ error: 'Error processing appointment. Please try again later.' });
            }

            console.log(`Appointment ${action.toLowerCase()} successfully.`);
            res.json({ message: `Appointment ${action.toLowerCase()} successfully.` });
        });
    });
});




// Update client data from admin page
app.put('/update-client/:id', (req, res) => {
    const clientId = req.params.id; // Get client ID from URL
    const { column_name, new_value } = req.body; // Get column and new value

    // Validate column_name against allowed columns
    const allowedColumns = ['password', 'mobile', 'name', 'email', 'location', 'age'];
    if (!allowedColumns.includes(column_name)) {
        return res.status(400).send("Invalid column name.");
    }

    // Build query using placeholders to prevent SQL injection
    const query = `UPDATE clients SET ?? = ? WHERE id = ?`;
    db.query(query, [column_name, new_value, clientId], (err, result) => {
        if (err) {
            console.error("Error updating client:", err);
            return res.status(500).send("Failed to update client.");
        }

        if (result.affectedRows === 0) {
            return res.status(404).send("Client not found.");
        }

        res.status(200).send("Client updated successfully.");
    });
});


// Update therapist data from admin page
app.put('/update-therapist/:id', (req, res) => {
    const therapistId = req.params.id; // Therapist ID from URL
    const { column_name, new_value } = req.body; // Get column and value

    // Validate column_name against allowed columns
    const allowedColumns = ['id','name', 'mobile', 'email', 'speciality', 'password'];
    if (!allowedColumns.includes(column_name)) {
        return res.status(400).send("Invalid column name.");
    }

    // Build query using placeholders to prevent SQL injection
    const query = `UPDATE therapists SET ?? = ? WHERE id = ?`;
    db.query(query, [column_name, new_value, therapistId], (err, result) => {
        if (err) {
            console.error("Error updating therapist:", err);
            return res.status(500).send("Failed to update therapist.");
        }

        if (result.affectedRows === 0) {
            return res.status(404).send("Therapist not found.");
        }

        res.status(200).send("Therapist updated successfully.");
    });
});


// Delete any row from clients, therapists, or appointments tables
app.delete('/delete-data', (req, res) => {
    const { table_name, id_column, id_value } = req.body;

    // Validate table_name and id_column against allowed tables and columns
    const allowedTables = ['clients', 'therapists', 'appointments'];
    const allowedColumns = {
        clients: ['id'],
        therapists: ['id'],
        appointments: ['id']
    };

    if (!allowedTables.includes(table_name) || !allowedColumns[table_name].includes(id_column)) {
        return res.status(400).send("Invalid table name or ID column.");
    }

    // Build the query to delete the row
    const query = `DELETE FROM ?? WHERE ?? = ?`;
    db.query(query, [table_name, id_column, id_value], (err, result) => {
        if (err) {
            console.error("Error deleting data:", err);
            return res.status(500).send("Failed to delete data.");
        }

        if (result.affectedRows === 0) {
            return res.status(404).send("Row not found.");
        }

        res.status(200).send("Data deleted successfully.");
    });
});


app.get('/search-therapists', (req, res) => {
    const { problem } = req.query; // Get the search term from the query parameters

    const query = `SELECT * FROM therapists WHERE speciality LIKE ?`;
    db.query(query, [`%${problem}%`], (err, results) => {
        if (err) {
            console.error("Error searching therapists:", err);
            return res.status(500).send("Failed to search therapists.");
        }
        res.status(200).json(results); // Return the matched rows
    });
});



// Route to fetch therapist names
app.get('/get-therapists', (req, res) => {
    const sql = 'SELECT name FROM therapists'; // Replace 'Name' with the actual column name in the Therapists table

    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error fetching therapists:', err);
            res.status(500).json({ error: 'Failed to fetch therapists.' });
        } else {
            res.status(200).json(results);
        }
    });
});

//route to submit feedback
app.post('/submit-feedback', (req, res) => {
    const { therapistName, feedbackText, rating } = req.body;

    // Assume the clientName is retrieved from the session
    const clientName = req.session.client.name; // Adjust based on your session management setup

    if (!clientName) {
        return res.status(400).send('Client not logged in.');
    }

    const sql = `INSERT INTO Feedback (ClientName, TherapistName, FeedbackText, Rating) 
                 VALUES (?, ?, ?, ?)`;

    db.query(sql, [clientName, therapistName, feedbackText, rating], (err, result) => {
        if (err) {
            console.error('Error inserting feedback:', err);
            res.status(500).send('Error saving feedback.');
        } else {
            res.status(200).send('Feedback submitted successfully!');
        }
    });
});

// Route to fetch feedback table data
app.get('/get-feedback', (req, res) => {
    const sql = `SELECT FeedbackId, ClientName, TherapistName, FeedbackText, Rating FROM Feedback`;

    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error fetching feedback:', err);
            res.status(500).json({ error: 'Failed to fetch feedback data.' });
        } else {
            res.status(200).json(results);
        }
    });
});







// Start the server
const PORT = process.env.PORT || 3000; // Set port to 3000 or the value from environment variables
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
