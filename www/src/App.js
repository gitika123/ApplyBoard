import React, { useState, useEffect } from 'react';
import { Container, Jumbotron, Row, Col, Alert, Button } from 'reactstrap';
import axios from 'axios';
import Board from './Board';
import './App.css';
import config from './config';

const PIPELINE = ['SAVED', 'APPLIED', 'OA', 'PHONE', 'ONSITE', 'OFFER'];

function App() {
  const [alert, setAlert] = useState('');
  const [alertStyle, setAlertStyle] = useState('info');
  const [alertVisible, setAlertVisible] = useState(false);
  const [idToken, setIdToken] = useState('');
  const [applications, setApplications] = useState([]);

  useEffect(() => {
    getIdToken();
  }, []);

  useEffect(() => {
    if (idToken.length > 0) {
      listApplications();
    }
  }, [idToken]);

  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      window.location.href = config.redirect_url;
      return Promise.reject(error);
    }
  );

  function showAlert(message, style = 'info') {
    setAlert(message);
    setAlertStyle(style);
    setAlertVisible(true);
  }

  const clearCredentials = () => {
    window.location.href = config.redirect_url;
  };

  const getIdToken = () => {
    const hash = window.location.hash.substr(1);
    hash.split('&').forEach((object) => {
      const keyVal = object.split('=');
      if (keyVal[0] === 'id_token') {
        setIdToken(keyVal[1]);
      }
    });
  };

  const authHeaders = () => ({ Authorization: idToken });

  const listApplications = async () => {
    const result = await axios({
      url: `${config.api_base_url}/applications`,
      headers: authHeaders(),
    }).catch((error) => console.log(error));

    if (result && result.status === 401) {
      clearCredentials();
    } else if (result && result.status === 200) {
      setApplications(result.data.Items || []);
    }
  };

  const addApplication = async () => {
    const company = document.getElementById('company').value.trim();
    const roleTitle = document.getElementById('roleTitle').value.trim();
    const priority = document.getElementById('priority').value;
    const notes = document.getElementById('notes').value.trim();
    if (!company || !roleTitle) {
      showAlert('Company and role are required', 'warning');
      return;
    }

    const result = await axios({
      method: 'POST',
      url: `${config.api_base_url}/applications`,
      headers: authHeaders(),
      data: { company, roleTitle, priority, notes, status: 'SAVED' },
    });

    if (result && (result.status === 200 || result.status === 201)) {
      document.getElementById('company').value = '';
      document.getElementById('roleTitle').value = '';
      document.getElementById('notes').value = '';
      listApplications();
      showAlert('Application saved to DynamoDB', 'success');
    }
  };

  const deleteApplication = async (itemId) => {
    const result = await axios({
      method: 'DELETE',
      url: `${config.api_base_url}/applications/${itemId}`,
      headers: authHeaders(),
    });
    if (result && result.status === 200) {
      setApplications((prev) => prev.filter((item) => item.id !== itemId));
    }
  };

  const advanceStatus = async (item) => {
    const idx = PIPELINE.indexOf(item.status);
    const next = idx >= 0 && idx < PIPELINE.length - 1 ? PIPELINE[idx + 1] : item.status;
    if (next === item.status) {
      showAlert('Already at end of positive pipeline (or terminal status)', 'info');
      return;
    }
    const result = await axios({
      method: 'POST',
      url: `${config.api_base_url}/applications/${item.id}/status`,
      headers: authHeaders(),
      data: { status: next },
    });
    if (result && result.status === 200) {
      listApplications();
    }
  };

  return (
    <div className="App">
      <Container>
        <Alert color={alertStyle} isOpen={alertVisible} toggle={() => setAlertVisible(false)}>
          {alert}
        </Alert>
        <Jumbotron className="board-hero">
          <Row>
            <Col md="5" className="logo">
              <p className="eyebrow">ApplyBoard</p>
              <h1>Track every application</h1>
              <p>
                Cognito-authenticated CRUD over DynamoDB. Filter by pipeline status through a
                StatusByOwner GSI. Built for interview-prep hygiene and AWS data-platform practice.
              </p>
              <p className="stack">
                Lambda · API Gateway · DynamoDB · Cognito · Amplify · SAM
              </p>
            </Col>
            <Col md="7">
              {idToken.length > 0 ? (
                <Board
                  applications={applications}
                  addApplication={addApplication}
                  deleteApplication={deleteApplication}
                  advanceStatus={advanceStatus}
                />
              ) : (
                <Button
                  href={`https://${config.cognito_hosted_domain}/login?response_type=token&client_id=${config.aws_user_pools_web_client_id}&redirect_uri=${config.redirect_url}`}
                  color="primary"
                  className="mt-5"
                >
                  Log in with Cognito
                </Button>
              )}
            </Col>
          </Row>
        </Jumbotron>
      </Container>
    </div>
  );
}

export default App;
