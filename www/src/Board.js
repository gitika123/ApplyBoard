import React, { useState } from 'react';
import { Button, ButtonGroup, Form, FormGroup, Input, Label, Row, Col, Badge } from 'reactstrap';
import './Board.css';

const STATUSES = ['ALL', 'SAVED', 'APPLIED', 'OA', 'PHONE', 'ONSITE', 'OFFER', 'REJECTED'];

function Board({ applications, addApplication, deleteApplication, advanceStatus }) {
  const [filter, setFilter] = useState('ALL');

  const visible = applications.filter(
    (item) => filter === 'ALL' || item.status === filter
  );

  return (
    <div className="Board">
      <Row>
        <Col xs="12" className="mt-1 mb-2">
          <Form>
            <FormGroup>
              <Label for="company">Company</Label>
              <Input type="text" id="company" placeholder="Amazon" />
            </FormGroup>
            <FormGroup>
              <Label for="roleTitle">Role</Label>
              <Input type="text" id="roleTitle" placeholder="SDE, AWS Data Services" />
            </FormGroup>
            <FormGroup>
              <Label for="priority">Priority</Label>
              <Input type="select" id="priority" defaultValue="P1">
                <option value="P0">P0</option>
                <option value="P1">P1</option>
                <option value="P2">P2</option>
              </Input>
            </FormGroup>
            <FormGroup>
              <Label for="notes">Notes</Label>
              <Input type="textarea" id="notes" placeholder="Referral, OA date, prep topics" />
            </FormGroup>
            <Button onClick={addApplication} color="primary">Add application</Button>
          </Form>
        </Col>

        <Col xs="12" className="mb-2">
          <ButtonGroup className="flex-wrap">
            {STATUSES.map((status) => (
              <Button
                key={status}
                size="sm"
                onClick={() => setFilter(status)}
                color={filter === status ? 'primary' : 'secondary'}
                className="mb-1"
              >
                {status}
              </Button>
            ))}
          </ButtonGroup>
        </Col>

        <Col xs="12">
          <ul className="list-group">
            {visible.map((item) => (
              <li className="list-group-item" key={item.id}>
                <Row className="align-items-center">
                  <Col xs="8">
                    <strong>{item.company}</strong> — {item.roleTitle}
                    <div className="meta">
                      <Badge color="info" className="mr-1">{item.status}</Badge>
                      <Badge color="dark" className="mr-1">{item.priority}</Badge>
                      <span className="text-muted small">{item.notes}</span>
                    </div>
                  </Col>
                  <Col xs="4" className="text-right">
                    <Button
                      size="sm"
                      color="success"
                      className="mr-1"
                      onClick={() => advanceStatus(item)}
                      title="Advance pipeline status"
                    >
                      Advance
                    </Button>
                    <Button
                      size="sm"
                      color="danger"
                      onClick={() => deleteApplication(item.id)}
                      title="Delete"
                    >
                      Delete
                    </Button>
                  </Col>
                </Row>
              </li>
            ))}
          </ul>
        </Col>
      </Row>
    </div>
  );
}

export default Board;
