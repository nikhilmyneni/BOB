// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract Voting {
    struct Candidate {
        uint256 id;
        string name;
        string party;
        uint256 voteCount;
    }

    address public owner;
    mapping(uint256 => Candidate) public candidates;
    mapping(address => bool) public voters;
    uint256 public countCandidates;
    uint256 public votingEnd;
    uint256 public votingStart;

    event CandidateAdded(uint256 indexed id, string name, string party);
    event VoteCast(address indexed voter, uint256 indexed candidateId);
    event DatesSet(uint256 startDate, uint256 endDate);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner can call this");
        _;
    }

    modifier validCandidate(uint256 candidateId) {
        require(candidateId > 0 && candidateId <= countCandidates, "Invalid candidate ID");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function addCandidate(string memory name, string memory party) public onlyOwner returns (uint256) {
        require(bytes(name).length > 0, "Name cannot be empty");
        require(bytes(party).length > 0, "Party cannot be empty");
        countCandidates++;
        candidates[countCandidates] = Candidate(countCandidates, name, party, 0);
        emit CandidateAdded(countCandidates, name, party);
        return countCandidates;
    }

    function vote(uint256 candidateId) public validCandidate(candidateId) {
        require(block.timestamp >= votingStart && block.timestamp < votingEnd, "Voting is not active");
        require(!voters[msg.sender], "Already voted");
        voters[msg.sender] = true;
        candidates[candidateId].voteCount++;
        emit VoteCast(msg.sender, candidateId);
    }

    function checkVote() public view returns (bool) {
        return voters[msg.sender];
    }

    function getCountCandidates() public view returns (uint256) {
        return countCandidates;
    }

    function getCandidate(uint256 candidateId) public view validCandidate(candidateId)
        returns (uint256, string memory, string memory, uint256)
    {
        Candidate storage c = candidates[candidateId];
        return (c.id, c.name, c.party, c.voteCount);
    }

    function setDates(uint256 _startDate, uint256 _endDate) public onlyOwner {
        require(votingEnd == 0 && votingStart == 0, "Dates already set");
        require(_startDate > block.timestamp, "Start must be in future");
        require(_endDate > _startDate, "End must be after start");
        votingStart = _startDate;
        votingEnd = _endDate;
        emit DatesSet(_startDate, _endDate);
    }

    function getDates() public view returns (uint256, uint256) {
        return (votingStart, votingEnd);
    }
}
